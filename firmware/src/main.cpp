/**
 * PADI-DRY ESP32 Firmware (PlatformIO)
 *
 * PERINGATAN KESELAMATAN:
 * Kode ini BUKAN pengganti pemutus suhu fisik (thermal limiter), sekering listrik,
 * maupun tombol Emergency Stop fisik! Emergency Stop fisik WAJIB memutus daya
 * pemanas/biomassa secara langsung (hardwired NC contactor), TIDAK lewat ESP32.
 *
 * Library Firebase: mobizt/FirebaseClient (pengganti resmi Firebase-ESP-Client).
 * Catatan pin GPIO 35: input-only TANPA resistor internal pull-up/pull-down.
 * WAJIB pasang resistor pull-up eksternal 10 kOhm ke 3,3V!
 */

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <Wire.h>
#include <time.h>
#include <Adafruit_SHT31.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <ArduinoJson.h>
#include <FirebaseClient.h>

// ======================= KONFIGURASI PENGGUNA =======================
#define WIFI_SSID        "NAMA_WIFI_ANDA"
#define WIFI_PASSWORD    "PASSWORD_WIFI_ANDA"

#define API_KEY          "FIREBASE_WEB_API_KEY"
#define DATABASE_URL     "https://PROJECT-ID-default-rtdb.asia-southeast1.firebasedatabase.app"
#define DEVICE_EMAIL     "padidry001@device.local"
#define DEVICE_PASS      "GANTI_PASSWORD_KUAT_PERANGKAT"
#define DEVICE_ID        "PADI-DRY-001"

// Status pemasangan sensor (true = terpasang, false = kirim null)
constexpr bool HAS_TEMP_OUTLET = false;
constexpr bool HAS_LIGHT_SENSOR = true;
constexpr bool HAS_AIR_SPEED = false;
constexpr bool HAS_LOAD_CELL = false;

// ======================= DEFINISI PIN ===============================
constexpr int PIN_ONE_WIRE_BUS   = 4;   // DS18B20 suhu gabah (wajib pull-up 4,7 kOhm ke 3,3V)
constexpr int PIN_FAN_PWM        = 25;  // MOSFET driver kipas DC
constexpr int PIN_BIOMASS_RELAY  = 26;  // Relay kontrol sekunder pemanas biomassa (interlock)
constexpr int PIN_DAMPER_SOLAR   = 27;  // Aktuator damper (HIGH = SOLAR, LOW = MIXED/CLOSED)
constexpr int PIN_SAFETY_RESET   = 32;  // Tombol fisik reset SAFETY (INPUT_PULLUP, tahan 2 detik)
constexpr int PIN_LIGHT_ADC      = 34;  // Sensor cahaya opsional (input-only)
constexpr int PIN_ESTOP_SENSE    = 35;  // Emergency Stop fisik (LOW = ditekan; WAJIB pull-up eksternal 10 kOhm ke 3,3V!)

// Batas keamanan keras lokal — WAJIB disesuaikan dengan literatur & hasil validasi alat!
constexpr float HARD_TEMP_MAX_C             = 55.0f;
constexpr float HARD_GRAIN_TEMP_MAX_C       = 45.0f;
constexpr unsigned long SEND_INTERVAL_MS    = 5000UL;
constexpr unsigned long CMD_POLL_INTERVAL   = 1500UL;
constexpr unsigned long BATCH_POLL_INTERVAL = 5000UL;
constexpr unsigned long RESET_HOLD_MS       = 2000UL;
constexpr unsigned long WIFI_RETRY_MS       = 10000UL;
constexpr unsigned long NTP_CHECK_MS        = 1000UL;
constexpr unsigned long NTP_RETRY_MS        = 30000UL;
constexpr time_t MIN_VALID_EPOCH            = 1700000000; // Nov 2023

// ======================= OBJEK GLOBAL ===============================
Adafruit_SHT31 sht31 = Adafruit_SHT31();
OneWire oneWire(PIN_ONE_WIRE_BUS);
DallasTemperature grainSensor(&oneWire);

WiFiClientSecure sslClient;
using AsyncClient = AsyncClientClass;
AsyncClient asyncClient(sslClient);
UserAuth userAuth(API_KEY, DEVICE_EMAIL, DEVICE_PASS);
FirebaseApp app;
RealtimeDatabase Database;

struct BufferedReading {
  float tempInlet;
  float tempGrain;
  float humidity;
  int lightLux;
  bool validSht;
  bool validGrain;
  unsigned long long timestampMs;
};

constexpr int BUFFER_SIZE = 30;
BufferedReading offlineBuffer[BUFFER_SIZE];
int bufferReadIdx = 0;
int bufferWriteIdx = 0;
int bufferCount = 0;

// Status aktuator & keselamatan lokal
bool fanOn = false;
int fanPwm = 0;
String damperState = "CLOSED";
bool biomassOn = false;
bool safetyLocked = false;
String safetyErrorCode = "";

// Status jaringan non-blocking
bool wifiConnecting = false;
unsigned long lastWifiAttemptMs = 0;
bool ntpRequested = false;
bool ntpSynced = false;
unsigned long lastNtpAttemptMs = 0;
unsigned long lastNtpCheckMs = 0;

// Batch aktif (dibaca otomatis dari /devices/{deviceId}/activeBatchId)
String activeBatchId = "";
bool batchSyncedOnce = false;

// Pelacakan segmen mode untuk /energy_logs
String currentLoggedMode = "";
String currentEnergyBatchId = "";
String currentModeReason = "Inisialisasi";
String pendingModeReason = "Inisialisasi";
unsigned long long currentModeStartMs = 0ULL;

// Timer loop
unsigned long lastSendMs = 0;
unsigned long lastCmdPollMs = 0;
unsigned long lastBatchPollMs = 0;
unsigned long resetHoldStartMs = 0;
bool prevShtValid = true;
bool prevGrainValid = true;

unsigned long long getEpochMs() {
  time_t nowSec = time(nullptr);
  if (nowSec < MIN_VALID_EPOCH) return 0ULL;
  return static_cast<unsigned long long>(nowSec) * 1000ULL;
}

String getCurrentModeString() {
  if (safetyLocked) return "SAFETY";
  if (biomassOn) return "HYBRID";
  if (fanOn) return "SOLAR";
  return "IDLE";
}

// Wi-Fi non-blocking berbasis millis() agar loop keselamatan tidak pernah tertahan
void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) {
    if (wifiConnecting) {
      Serial.println("[WiFi] Terhubung.");
      wifiConnecting = false;
    }
    return;
  }

  unsigned long now = millis();
  if (!wifiConnecting || (now - lastWifiAttemptMs >= WIFI_RETRY_MS)) {
    WiFi.disconnect(false);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    wifiConnecting = true;
    lastWifiAttemptMs = now;
    Serial.println("[WiFi] Memulai percobaan koneksi non-blocking...");
  }
}

// Sinkronisasi NTP non-blocking berbasis millis()
void syncNtpTime() {
  if (ntpSynced || WiFi.status() != WL_CONNECTED) return;

  unsigned long now = millis();
  if (!ntpRequested || (now - lastNtpAttemptMs >= NTP_RETRY_MS)) {
    configTime(0, 0, "pool.ntp.org", "time.google.com");
    ntpRequested = true;
    lastNtpAttemptMs = now;
    Serial.println("[NTP] Meminta sinkronisasi jam UTC (non-blocking)...");
  }

  if (now - lastNtpCheckMs >= NTP_CHECK_MS) {
    lastNtpCheckMs = now;
    if (time(nullptr) >= MIN_VALID_EPOCH) {
      ntpSynced = true;
      Serial.println("[NTP] Jam UTC berhasil disinkronkan.");
    }
  }
}

void pushAlertToCloud(const char* level, const char* kode, const char* pesan) {
  if (!app.ready() || WiFi.status() != WL_CONNECTED || !ntpSynced) return;
  unsigned long long ts = getEpochMs();
  if (ts == 0ULL) return;

  JsonDocument doc;
  doc["level"] = level;
  doc["kode"] = kode;
  doc["pesan"] = pesan;
  doc["waktu"] = ts;
  doc["dataType"] = "real";

  String payload;
  serializeJson(doc, payload);
  String path = String("/alerts/") + DEVICE_ID;
  Database.push<object_t>(asyncClient, path, object_t(payload));
}

void pushEnergyLogSegment(
  const String& batchId,
  const String& mode,
  unsigned long long startMs,
  unsigned long long endMs,
  const String& reason
) {
  if (batchId.length() == 0 || mode.length() == 0 || startMs == 0ULL || endMs < startMs) return;
  if (!app.ready() || WiFi.status() != WL_CONNECTED || !ntpSynced) return;

  JsonDocument doc;
  doc["deviceId"] = DEVICE_ID;
  doc["batchId"] = batchId;
  doc["mode"] = mode;
  doc["mulai"] = startMs;
  doc["selesai"] = endMs;
  doc["alasan"] = reason;
  doc["dataType"] = "real";

  String payload;
  serializeJson(doc, payload);
  String path = String("/energy_logs/") + DEVICE_ID + "/" + batchId;
  Database.push<object_t>(asyncClient, path, object_t(payload));
}

// Catat /energy_logs setiap kali mode berganti atau batch berakhir
void trackModeEnergyLog(const String& newMode, const char* reason, unsigned long long nowMs) {
  if (nowMs == 0ULL) return;

  if (activeBatchId.length() == 0) {
    if (currentLoggedMode.length() > 0 && currentEnergyBatchId.length() > 0) {
      pushEnergyLogSegment(currentEnergyBatchId, currentLoggedMode, currentModeStartMs, nowMs, currentModeReason);
      currentLoggedMode = "";
      currentEnergyBatchId = "";
      currentModeStartMs = 0ULL;
    }
    return;
  }

  if (currentEnergyBatchId != activeBatchId) {
    if (currentLoggedMode.length() > 0 && currentEnergyBatchId.length() > 0) {
      pushEnergyLogSegment(currentEnergyBatchId, currentLoggedMode, currentModeStartMs, nowMs, currentModeReason);
    }
    currentEnergyBatchId = activeBatchId;
    currentLoggedMode = newMode;
    currentModeStartMs = nowMs;
    currentModeReason = reason;
    return;
  }

  if (currentLoggedMode.length() == 0) {
    currentLoggedMode = newMode;
    currentModeStartMs = nowMs;
    currentModeReason = reason;
    return;
  }

  if (newMode != currentLoggedMode) {
    pushEnergyLogSegment(currentEnergyBatchId, currentLoggedMode, currentModeStartMs, nowMs, currentModeReason);
    currentLoggedMode = newMode;
    currentModeStartMs = nowMs;
    currentModeReason = reason;
  }
}

void applyActuators() {
  // Interlock keras: biomassa tidak boleh menyala saat SAFETY atau E-Stop ditekan
  bool eStopPressed = (digitalRead(PIN_ESTOP_SENSE) == LOW);
  if (safetyLocked || eStopPressed) {
    biomassOn = false;
  }
  // Interlock keras: kipas tidak boleh mati atau PWM < 180 selama biomassa menyala
  if (biomassOn) {
    fanOn = true;
    if (fanPwm < 180) fanPwm = 180;
  }
  digitalWrite(PIN_BIOMASS_RELAY, biomassOn ? HIGH : LOW);
  digitalWrite(PIN_DAMPER_SOLAR, (damperState == "SOLAR") ? HIGH : LOW);
  ledcWrite(0, fanOn ? constrain(fanPwm, 0, 255) : 0);
}

void enterSafetyMode(const char* code, const char* reason) {
  bool firstLock = !safetyLocked;
  safetyLocked = true;
  safetyErrorCode = code;
  biomassOn = false;
  damperState = "CLOSED";
  fanOn = true;
  fanPwm = 255; // Dinginkan ruang pengering
  pendingModeReason = String(code) + ": " + String(reason);
  applyActuators();

  if (firstLock) {
    Serial.printf("[SAFETY] %s: %s\n", code, reason);
    pushAlertToCloud("critical", code, reason);
    trackModeEnergyLog("SAFETY", pendingModeReason.c_str(), getEpochMs());
  }
}

void pushOffline(const BufferedReading& r) {
  offlineBuffer[bufferWriteIdx] = r;
  bufferWriteIdx = (bufferWriteIdx + 1) % BUFFER_SIZE;
  if (bufferCount < BUFFER_SIZE) {
    bufferCount++;
  } else {
    bufferReadIdx = (bufferReadIdx + 1) % BUFFER_SIZE;
  }
}

void pushSensorLogEntry(
  const String& batchId,
  float tIn,
  float tGrain,
  float rh,
  int lux,
  bool validSht,
  bool validGrain,
  unsigned long long ts
) {
  if (batchId.length() == 0 || ts == 0ULL) return;

  JsonDocument doc;
  doc["deviceId"] = DEVICE_ID;
  doc["batchId"] = batchId;
  doc["dataType"] = "real";
  if (validSht) {
    doc["tempInlet"] = round(tIn * 10.0) / 10.0;
    doc["humidity"] = round(rh * 10.0) / 10.0;
  } else {
    doc["tempInlet"] = nullptr;
    doc["humidity"] = nullptr;
  }
  if (validGrain) {
    doc["tempGrain"] = round(tGrain * 10.0) / 10.0;
  } else {
    doc["tempGrain"] = nullptr;
  }
  doc["tempOutlet"] = nullptr;
  doc["airSpeed"] = nullptr;
  doc["sampleMassKg"] = nullptr;
  if (HAS_LIGHT_SENSOR) doc["lightLux"] = lux;
  else doc["lightLux"] = nullptr;
  doc["timestamp"] = ts;
  doc["mode"] = getCurrentModeString();
  doc["fan"] = fanOn;
  doc["biomassHeater"] = biomassOn;

  String payload;
  serializeJson(doc, payload);
  String path = String("/sensor_logs/") + DEVICE_ID + "/" + batchId;
  Database.push<object_t>(asyncClient, path, object_t(payload));
}

void flushOfflineBuffer() {
  if (!app.ready() || WiFi.status() != WL_CONNECTED || !ntpSynced || !batchSyncedOnce) return;
  if (bufferCount == 0) return;

  if (activeBatchId.length() == 0) {
    bufferCount = 0;
    bufferReadIdx = 0;
    bufferWriteIdx = 0;
    return;
  }

  int sent = 0;
  while (bufferCount > 0 && sent < 5) {
    const BufferedReading& r = offlineBuffer[bufferReadIdx];
    bufferReadIdx = (bufferReadIdx + 1) % BUFFER_SIZE;
    bufferCount--;
    pushSensorLogEntry(activeBatchId, r.tempInlet, r.tempGrain, r.humidity, r.lightLux, r.validSht, r.validGrain, r.timestampMs);
    sent++;
  }
  Serial.printf("[SYNC] Mengirim %d rekaman dari buffer offline (sisa: %d).\n", sent, bufferCount);
}

// Baca ID batch berstatus RUNNING dari /devices/{deviceId}/activeBatchId
void pollActiveBatchId() {
  if (!app.ready() || WiFi.status() != WL_CONNECTED) return;

  String path = String("/devices/") + DEVICE_ID + "/activeBatchId";
  String raw = Database.get<String>(asyncClient, path);
  raw.trim();

  String nextBatchId = "";
  if (raw.length() > 0 && raw != "null") {
    if (raw.startsWith("\"") && raw.endsWith("\"") && raw.length() >= 2) {
      nextBatchId = raw.substring(1, raw.length() - 1);
    } else {
      nextBatchId = raw;
    }
  }

  batchSyncedOnce = true;
  if (nextBatchId != activeBatchId) {
    unsigned long long ts = getEpochMs();
    Serial.printf("[BATCH] Batch aktif berubah: '%s' -> '%s'\n", activeBatchId.c_str(), nextBatchId.c_str());
    activeBatchId = nextBatchId;
    if (ts > 0ULL) {
      trackModeEnergyLog(
        getCurrentModeString(),
        activeBatchId.length() > 0 ? "Batch aktif dimulai/dilanjutkan" : "Batch aktif selesai/dijeda",
        ts
      );
    }
  }
}

void updateCommandResponse(const String& cmdId, const char* state, const char* reason) {
  JsonDocument doc;
  doc["state"] = state;
  doc["reason"] = reason;
  String payload;
  serializeJson(doc, payload);
  String path = String("/commands/") + DEVICE_ID + "/" + cmdId;
  Database.update<object_t>(asyncClient, path, object_t(payload));
}

void pollAndProcessCommands(bool sensorsSafe, float tIn, float tGrain) {
  if (!app.ready() || WiFi.status() != WL_CONNECTED || !ntpSynced) return;
  unsigned long long nowMs = getEpochMs();
  if (nowMs == 0ULL) return;

  String path = String("/commands/") + DEVICE_ID;
  String rawJson = Database.get<String>(asyncClient, path);
  if (rawJson.length() == 0 || rawJson == "null") return;

  JsonDocument doc;
  if (deserializeJson(doc, rawJson)) return;
  JsonObject root = doc.as<JsonObject>();

  for (JsonPair kv : root) {
    String cmdId = kv.key().c_str();
    JsonObject cmd = kv.value().as<JsonObject>();
    String state = cmd["state"] | "";
    if (state != "pending") continue;

    unsigned long long expiresAt = cmd["expiresAt"] | 0ULL;
    String type = cmd["type"] | "";
    bool checklistOk = cmd["safetyChecklistConfirmed"] | false;

    if (expiresAt > 0ULL && nowMs > expiresAt) {
      updateCommandResponse(cmdId, "expired", "Permintaan kedaluwarsa (>30 detik).");
      continue;
    }

    if (type == "REQUEST_BIOMASS_ON") {
      if (!checklistOk) {
        updateCommandResponse(cmdId, "rejected", "Checklist keselamatan operator belum dikonfirmasi.");
      } else if (safetyLocked) {
        updateCommandResponse(cmdId, "rejected", "Perangkat sedang dalam mode SAFETY.");
      } else if (digitalRead(PIN_ESTOP_SENSE) == LOW) {
        updateCommandResponse(cmdId, "rejected", "Emergency Stop fisik sedang ditekan.");
      } else if (!sensorsSafe) {
        updateCommandResponse(cmdId, "rejected", "Sensor suhu tidak valid; interlock menolak aktivasi biomassa.");
      } else if (tIn >= HARD_TEMP_MAX_C || tGrain >= HARD_GRAIN_TEMP_MAX_C) {
        updateCommandResponse(cmdId, "rejected", "Suhu sudah mencapai batas atas pengamanan.");
      } else {
        biomassOn = true;
        damperState = "MIXED";
        fanOn = true;
        if (fanPwm < 180) fanPwm = 190;
        pendingModeReason = "Operator mengaktifkan biomassa (checklist lulus)";
        applyActuators();
        trackModeEnergyLog(getCurrentModeString(), pendingModeReason.c_str(), nowMs);
        updateCommandResponse(cmdId, "accepted", "Biomassa diaktifkan setelah interlock lulus.");
      }
    } else if (type == "REQUEST_BIOMASS_OFF") {
      biomassOn = false;
      damperState = "SOLAR";
      pendingModeReason = "Operator mematikan biomassa";
      applyActuators();
      trackModeEnergyLog(getCurrentModeString(), pendingModeReason.c_str(), nowMs);
      updateCommandResponse(cmdId, "accepted", "Pemanas biomassa dimatikan oleh perangkat.");
    } else if (type == "SET_FAN") {
      if (safetyLocked) {
        updateCommandResponse(cmdId, "rejected", "Tidak dapat mematikan kipas saat mode SAFETY.");
      } else {
        bool wantOn = cmd["value"] | false;
        if (!wantOn && biomassOn) {
          updateCommandResponse(cmdId, "rejected", "Matikan biomassa sebelum mematikan kipas.");
          continue;
        }
        fanOn = wantOn;
        fanPwm = wantOn ? max(fanPwm, 180) : 0;
        pendingModeReason = wantOn ? "Operator menyalakan kipas" : "Operator mematikan kipas";
        applyActuators();
        trackModeEnergyLog(getCurrentModeString(), pendingModeReason.c_str(), nowMs);
        updateCommandResponse(cmdId, "accepted", wantOn ? "Kipas dinyalakan." : "Kipas dimatikan.");
      }
    } else if (type == "SET_FAN_PWM") {
      int pwm = constrain(cmd["value"] | 0, 0, 255);
      if (biomassOn && pwm < 180) {
        updateCommandResponse(cmdId, "rejected", "PWM minimal 180 selama biomassa menyala.");
        continue;
      }
      fanPwm = safetyLocked ? 255 : pwm;
      fanOn = (fanPwm > 0);
      pendingModeReason = "Operator memperbarui PWM kipas";
      applyActuators();
      trackModeEnergyLog(getCurrentModeString(), pendingModeReason.c_str(), nowMs);
      updateCommandResponse(cmdId, "accepted", "PWM kipas diperbarui.");
    } else if (type == "SET_DAMPER") {
      String target = cmd["value"] | "CLOSED";
      damperState = target;
      applyActuators();
      updateCommandResponse(cmdId, "accepted", "Posisi damper diperbarui.");
    } else if (type == "RESET_SAFETY") {
      if (!sensorsSafe || digitalRead(PIN_ESTOP_SENSE) == LOW || tIn >= HARD_TEMP_MAX_C || tGrain >= HARD_GRAIN_TEMP_MAX_C) {
        updateCommandResponse(cmdId, "rejected", "Interlock belum aman untuk mereset mode SAFETY.");
      } else {
        safetyLocked = false;
        safetyErrorCode = "";
        damperState = "SOLAR";
        pendingModeReason = "Reset mode SAFETY oleh operator";
        applyActuators();
        trackModeEnergyLog(getCurrentModeString(), pendingModeReason.c_str(), nowMs);
        updateCommandResponse(cmdId, "accepted", "Mode SAFETY direset setelah seluruh sensor normal.");
      }
    } else {
      updateCommandResponse(cmdId, "rejected", "Tipe perintah tidak dikenali perangkat.");
    }
  }
}

void sendTelemetryToCloud(float tIn, float tGrain, float rh, int lux, bool validSht, bool validGrain) {
  if (!app.ready() || WiFi.status() != WL_CONNECTED || !ntpSynced) return;
  unsigned long long ts = getEpochMs();
  if (ts == 0ULL) return;

  String base = String("/devices/") + DEVICE_ID;
  String modeStr = getCurrentModeString();

  // 1. Sensors (sensor tak terpasang selalu dikirim null)
  JsonDocument sDoc;
  if (validSht) {
    sDoc["tempInlet"] = round(tIn * 10.0) / 10.0;
    sDoc["humidity"] = round(rh * 10.0) / 10.0;
  } else {
    sDoc["tempInlet"] = nullptr;
    sDoc["humidity"] = nullptr;
  }
  if (validGrain) sDoc["tempGrain"] = round(tGrain * 10.0) / 10.0;
  else sDoc["tempGrain"] = nullptr;
  sDoc["tempOutlet"] = nullptr;
  if (HAS_LIGHT_SENSOR) sDoc["lightLux"] = lux;
  else sDoc["lightLux"] = nullptr;
  sDoc["airSpeed"] = nullptr;
  sDoc["sampleMassKg"] = nullptr;
  sDoc["timestamp"] = ts;

  String sPayload;
  serializeJson(sDoc, sPayload);
  Database.set<object_t>(asyncClient, base + "/sensors", object_t(sPayload));

  // 2. Actuators
  JsonDocument aDoc;
  aDoc["fan"] = fanOn;
  aDoc["fanPwm"] = fanPwm;
  aDoc["damper"] = damperState;
  aDoc["biomassHeater"] = biomassOn;

  String aPayload;
  serializeJson(aDoc, aPayload);
  Database.set<object_t>(asyncClient, base + "/actuators", object_t(aPayload));

  // 3. Status
  JsonDocument stDoc;
  stDoc["online"] = true;
  stDoc["lastSeen"] = ts;
  stDoc["mode"] = modeStr;
  if (safetyLocked) stDoc["errorCode"] = safetyErrorCode;
  else stDoc["errorCode"] = nullptr;

  String stPayload;
  serializeJson(stDoc, stPayload);
  Database.set<object_t>(asyncClient, base + "/status", object_t(stPayload));

  // 4. Riwayat sensor & energi untuk batch RUNNING
  if (activeBatchId.length() > 0) {
    pushSensorLogEntry(activeBatchId, tIn, tGrain, rh, lux, validSht, validGrain, ts);
  }
  trackModeEnergyLog(modeStr, pendingModeReason.c_str(), ts);
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BIOMASS_RELAY, OUTPUT);
  pinMode(PIN_DAMPER_SOLAR, OUTPUT);
  pinMode(PIN_SAFETY_RESET, INPUT_PULLUP);
  pinMode(PIN_ESTOP_SENSE, INPUT); // GPIO 35 wajib pull-up eksternal 10 kOhm ke 3,3V!
  digitalWrite(PIN_BIOMASS_RELAY, LOW);

  ledcSetup(0, 20000, 8);
  ledcAttachPin(PIN_FAN_PWM, 0);
  ledcWrite(0, 0);

  Wire.begin();
  if (!sht31.begin(0x44)) {
    Serial.println("PERINGATAN: SHT31 tidak ditemukan di alamat 0x44!");
  }
  grainSensor.begin();

  // Wi-Fi dimulai non-blocking agar proteksi lokal aktif sejak detik pertama
  connectWiFi();

  // Untuk produksi: pasang Root CA Google/Firebase menggunakan sslClient.setCACert(...)
  sslClient.setInsecure();
  initializeApp(asyncClient, app, getAuth(userAuth));
  app.getApp<RealtimeDatabase>(Database);
  Database.url(DATABASE_URL);
}

void loop() {
  // 1. Pemeriksaan Emergency Stop fisik (selalu prioritas #1, independen dari Wi-Fi/cloud)
  bool eStopPressed = (digitalRead(PIN_ESTOP_SENSE) == LOW);
  if (eStopPressed) {
    enterSafetyMode("ESTOP", "Emergency Stop fisik ditekan!");
  }

  // 2. Pembacaan tombol reset SAFETY fisik (tahan >= 2 detik saat kondisi aman)
  if (safetyLocked && digitalRead(PIN_SAFETY_RESET) == LOW) {
    if (resetHoldStartMs == 0) {
      resetHoldStartMs = millis();
    } else if (millis() - resetHoldStartMs >= RESET_HOLD_MS) {
      if (!eStopPressed && prevShtValid && prevGrainValid) {
        safetyLocked = false;
        safetyErrorCode = "";
        damperState = "SOLAR";
        pendingModeReason = "Reset SAFETY fisik oleh operator";
        applyActuators();
        Serial.println("[SAFETY] Direset lewat tombol fisik.");
        pushAlertToCloud("info", "SAFETY_RESET", "Mode SAFETY direset secara fisik oleh operator.");
        trackModeEnergyLog(getCurrentModeString(), pendingModeReason.c_str(), getEpochMs());
      }
      resetHoldStartMs = 0;
    }
  } else {
    resetHoldStartMs = 0;
  }

  unsigned long now = millis();

  // 3. Pembacaan sensor & fail-safe lokal (selalu berjalan meski Wi-Fi/cloud bermasalah)
  if (now - lastSendMs >= SEND_INTERVAL_MS) {
    lastSendMs = now;

    float tIn = sht31.readTemperature();
    float rh = sht31.readHumidity();
    grainSensor.requestTemperatures();
    float tGrain = grainSensor.getTempCByIndex(0);
    int lux = HAS_LIGHT_SENSOR ? analogRead(PIN_LIGHT_ADC) : 0;

    bool shtValid = !isnan(tIn) && !isnan(rh) && tIn > -10.0f && tIn < 100.0f;
    bool grainValid = (tGrain != DEVICE_DISCONNECTED_C) && tGrain > -10.0f && tGrain < 100.0f;
    prevShtValid = shtValid;
    prevGrainValid = grainValid;

    // 4. Interlock keras lokal untuk KEDUA sensor & batas suhu
    if (!shtValid) {
      enterSafetyMode("SHT31_ERR", "Sensor suhu/RH udara (SHT31) gagal terbaca.");
    } else if (!grainValid) {
      enterSafetyMode("DS18B20_ERR", "Sensor suhu gabah (DS18B20) gagal terbaca.");
    } else if (tIn >= HARD_TEMP_MAX_C) {
      biomassOn = false;
      applyActuators();
      enterSafetyMode("OVER_TEMP", "Suhu udara masuk melampaui batas aman keras.");
    } else if (tGrain >= HARD_GRAIN_TEMP_MAX_C) {
      biomassOn = false;
      applyActuators();
      enterSafetyMode("GRAIN_OVER_TEMP", "Suhu gabah melampaui batas aman keras.");
    }

    if (WiFi.status() == WL_CONNECTED && ntpSynced && app.ready()) {
      flushOfflineBuffer();
      sendTelemetryToCloud(tIn, tGrain, rh, lux, shtValid, grainValid);
    } else {
      unsigned long long ts = getEpochMs();
      if (ts > 0ULL) {
        pushOffline({tIn, tGrain, rh, lux, shtValid, grainValid, ts});
      }
    }
  }

  // 5. Layanan jaringan non-blocking (Wi-Fi, NTP, Firebase)
  connectWiFi();
  syncNtpTime();
  if (WiFi.status() == WL_CONNECTED) {
    app.loop();
  }

  // 6. Sinkronisasi activeBatchId dari database
  if (now - lastBatchPollMs >= BATCH_POLL_INTERVAL) {
    lastBatchPollMs = now;
    if (WiFi.status() == WL_CONNECTED && app.ready()) {
      pollActiveBatchId();
    }
  }

  // 7. Polling perintah masuk dari /commands/{deviceId}
  if (now - lastCmdPollMs >= CMD_POLL_INTERVAL) {
    lastCmdPollMs = now;
    if (WiFi.status() == WL_CONNECTED && app.ready() && ntpSynced) {
      float tIn = sht31.readTemperature();
      grainSensor.requestTemperatures();
      float tGrain = grainSensor.getTempCByIndex(0);
      bool ok = !isnan(tIn) && tGrain != DEVICE_DISCONNECTED_C;
      pollAndProcessCommands(ok, tIn, tGrain);
    }
  }
}
