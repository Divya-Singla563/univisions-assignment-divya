# Trust Signals: Lightweight Asynchronous Behavioral Risk Engine

Trust-Signals is a high-performance, production-style behavioral risk engine built with Node.js, Express, TypeScript, MongoDB, and Redis. It ingests user activity logs, handles them asynchronously via background job queues (BullMQ), runs a multi-signal risk rating matrix, flags suspicious users, and blocks them with 2FA OTP verification and rate-limited bruteforce locks.

---

## 📌 Architecture Diagram

```
[ Client ]
    │
    ▼ (Fast Ingest)
┌──────────────────────────────────────────────┐
│  POST /activity (Express Ingest Router)     │
└───────────┬───────────────────────┬──────────┘
            │                       │
            ▼ (Durable Store)       ▼ (Job Dispatch)
    ┌──────────────┐        ┌──────────────────────┐
    │   MongoDB    │        │  BullMQ Queue Client │
    │  (Activity)  │        │  ('activity-queue')  │
    └──────────────┘        └──────────┬───────────┘
                                       │ (Async Network Broker)
                                       ▼
                            ┌──────────────────────┐
                            │    Redis Cluster     │
                            └──────────┬───────────┘
                                       │ (Job Pull)
                                       ▼
                            ┌──────────────────────┐
                            │  BullMQ Worker Node  │
                            └──────────┬───────────┘
                                       │ (Evaluates Profile Context)
                                       ▼
                            ┌──────────────────────┐
                            │     Risk Engine      │
                            └──────────┬───────────┘
                                       ├────────────────────────────┐
                                       ▼ (Update Durable Profile)   ▼ (High-Speed Cache aside)
                               ┌──────────────┐             ┌─────────────────────┐
                               │   MongoDB    │             │    Redis Cache      │
                               │    (Risk)    │             │   ('risk:userId')   │
                               └──────────────┘             └─────────────────────┘
```

---

## 🔍 Behavioral Risk Engine: Detailed Signals

The Risk Engine calculates risk scores in the range **`0` - `100`** and assigns risk levels:
- **`LOW`** (0 - 34)
- **`MEDIUM`** (35 - 69)
- **`HIGH`** (70 - 100) — *Triggers immediate MFA requirement (`otpRequired = true`)*

### Configured Risk Signals & Weights

| # | Signal Code | Score Weight | Description / Triggering Rule | Reasons Returned |
|---|-------------|--------------|-------------------------------|------------------|
| 1 | **New Device** | **20** | User's device is not found in their past 20 recorded historical logs. | `"New device detected"` |
| 2 | **New IP** | **20** | User's current IP address is not seen in their past 20 recorded historical logs. | `"New IP detected"` |
| 3 | **Failed Login** | **30** | The incoming activity type is explicitly logged as `FAILED_LOGIN`. | `"Failed login attempt detected"` |
| 4 | **Activity Velocity** | **25** | The user performs more than 5 distinct actions within a 1-minute window. | `"High activity frequency (X actions within 1 minute)"` |
| 5 | **MFA Validation Fails** | **30** | The user has recorded an OTP `FAILED` or `LOCKED` audit trail log within the last 15 minutes. | `"Repeated OTP failures or lockout detected in the last 15 minutes"` |
| 6 | **Suspect Context sensitive**| **40** | The action is critical (`SENSITIVE_ACTION`, `WITHDRAWAL`, `PASSWORD_RESET`) and occurs while the user's active risk level is already `MEDIUM`/`HIGH` or they logged a `FAILED_LOGIN` in the past 10 minutes. | `"Sensitive action performed after suspicious behavior or elevated risk"` |

---

## 🔐 OTP Lifecycle and Rate-Limiting Lockout

To protect endpoints against automated brute-force attacks:
- **Generation**: Creates a secure, cryptographically simple 6-digit verification code.
- **Cache Registry**: Stores the code in Redis under the namespace `otp:${userId}` with a strict **5-minute expiry (300 seconds)**.
- **Lockout Protections**: Maintains an attempt counter `otp_attempts:${userId}` in Redis.
  - If a user submits **3 incorrect codes** within the expiry window, a **15-minute lockout flag** is registered in Redis under `otp_lock:${userId}`.
  - While the lockout is active, all further requests to `/otp/request` or `/otp/verify` are blocked instantly with a **`429 Too Many Requests`** status.
- **Auditing**: Every OTP generation, failure, lockout, and successful verification logs a transaction inside MongoDB (`OTPAudit` schema) for compliance and analytics.
- **Remediation**: Once verified, the Redis verification cache is cleared, and the user's active Risk record has its blocker flag reset (`otpRequired = false`) in both the Mongo database and Redis caches.

---

## 🛠️ Project Structure

```
src/
├── app.ts                  # Express application boots, mounts middleware
├── server.ts               # Env loading, client connections, graceful signals listener
├── config/
│   ├── db.ts               # MongoDB Mongoose connector & connection state hooks
│   └── redis.ts            # Redis client & BullMQ socket reconnect configuration
├── models/
│   ├── activity.model.ts   # Durably logged user actions schema
│   ├── risk.model.ts       # Dynamic computed user risk scores and levels
│   └── otpAudit.model.ts   # Compliance logs for OTP transactions
├── routes/
│   └── index.ts            # Core API routing, validations, and async express mapping
├── controllers/
│   ├── activity.controller.ts # Validates input, logs to Mongo, dispatches job, returns 202
│   ├── risk.controller.ts     # Fetches user rating details
│   ├── otp.controller.ts      # OTP requests and verification handlers
│   └── health.controller.ts   # Systems diagnostic endpoint
├── services/
│   ├── risk.service.ts     # High-speed cache-aside layer (Redis -> Mongo fallback)
│   └── otp.service.ts      # Code generator, Redis tracker, brute counter, and DB audit logger
├── workers/
│   └── activity.worker.ts  # BullMQ Worker polling and evaluating risk engine profiles
├── risk/
│   └── riskEngine.ts       # Core logic for the 6 modular risk signals
├── utils/
│   └── logger.ts           # Timestamps and colored logging layout helper
└── tests/
    └── api.test.ts         # Comprehensive unit & fail-safe integration test suite
```

---

## ⚙️ Prerequisites & Setup

1. **Docker / Host Services**: Ensure local instances of **MongoDB** and **Redis** are active:
   - Redis: Port `6379`
   - MongoDB: Port `27017`

2. **Environment File**:
   Create a `.env` file in the root directory (based on `.env.example`):
   ```env
   PORT=3000
   MONGO_URL=mongodb://127.0.0.1:27017/trust-signals
   REDIS_HOST=127.0.0.1
   REDIS_PORT=6379
   ```

3. **Install Dependencies**:
   ```bash
   npm install
   ```

---

## 🚀 Active Commands

### 1. Run Development Server (with hot reloading)
Starts Nodemon to watch typescript files and automatically hot-reloads the Express API and the BullMQ background worker simultaneously:
```bash
npm run dev
```

### 2. Run Automated Test Suite
Runs all test modules with Jest and Supertest in isolated band modes.
> *Note: Pure Risk Engine unit tests will always execute. If MongoDB and Redis are offline, live database integration tests will be skipped automatically and safely with a console notice.*
```bash
npm run test
```

### 3. Compile Project Build
Cleans `dist/` and runs the TypeScript compiler `tsc`:
```bash
npm run build
```

### 4. Run Production Build
Launches compiled javascript distribution:
```bash
npm run start
```

---

## 📡 API Documentation

### 1. Health Diagnostic Dashboard
Verify connections across MongoDB, Redis, and active BullMQ queues.
* **Route**: `GET /health`
* **Response (200 Healthy)**:
```json
{
  "success": true,
  "timestamp": "2026-05-29T17:15:14.838Z",
  "data": {
    "mongodb": "CONNECTED",
    "redis": "CONNECTED",
    "queue": "ACTIVE"
  }
}
```

### 2. Log Activity (Asynchronous Processing)
Post user event payloads. This returns a fast `202 Accepted` response. Behind the scenes, the BullMQ worker picks up the job and runs the Risk Engine asynchronously.
* **Route**: `POST /activity`
* **Sample Payload**:
```json
{
  "userId": "user_sandbox_99",
  "type": "FAILED_LOGIN",
  "ip": "203.0.113.19",
  "device": "mobile_android_v14",
  "location": "Singapore",
  "metadata": {
    "attempt_no": 1
  }
}
```
* **Response (202 Accepted)**:
```json
{
  "success": true,
  "message": "Activity received and queued for risk processing",
  "data": {
    "activityId": "65b93d05f32a760b86a012a4",
    "jobId": "1"
  }
}
```

### 3. Get User Risk Profile (High Performance Query)
Retrieve calculated risk parameters.
* **Route**: `GET /risk/:userId`
* **Response (200 OK)**:
```json
{
  "success": true,
  "data": {
    "score": 50,
    "level": "MEDIUM",
    "reasons": [
      "New device detected",
      "Failed login attempt detected"
    ],
    "otpRequired": false
  }
}
```

### 4. Request OTP Verification
Manually request 2FA challenge code.
* **Route**: `POST /otp/request`
* **Payload**:
```json
{
  "userId": "user_sandbox_99"
}
```
* **Response (200 OK)**:
```json
{
  "success": true,
  "message": "OTP generated successfully. (Check application logs or view below for demo verification)",
  "data": {
    "otp": "283941"
  }
}
```

### 5. Verify OTP (Resets verification locks)
Submit OTP challenge to unlock dynamic actions and clear `otpRequired`.
* **Route**: `POST /otp/verify`
* **Payload**:
```json
{
  "userId": "user_sandbox_99",
  "otp": "283941"
}
```
* **Response (200 OK)**:
```json
{
  "success": true,
  "message": "OTP verified successfully. Suspicious lockout flags have been cleared."
}
```

---

## 🧪 Simulation / Walkthrough Flow

You can easily simulate a suspicious sequence using tools like **Postman** or **cURL**:

1. **Clean Slate**: Verify the default profile of a user:
   `GET /risk/user_jane`
   *Response: score = 0, level = LOW, otpRequired = false.*

2. **Trigger Initial Warnings**: Ingest a login action from a first device:
   `POST /activity` with `userId: user_jane`, `type: LOGIN`, `device: macbook`, `ip: 10.0.0.1`.

3. **Induce Alert Flags (Failed Logins)**: Trigger failed logs to raise scoring:
   `POST /activity` with `userId: user_jane`, `type: FAILED_LOGIN`, `device: macbook`, `ip: 10.0.0.1`.
   *Worker Log: Risk evaluated score=30, level=LOW.*

4. **Add Threat Velocity (New Device, New IP, High Frequency)**:
   Submit 6 quick activities from a new device: `type: LOGIN`, `device: browser_opera`, `ip: 172.16.0.40`.
   *Worker Log: [SECURITY ALERT] SUSPICIOUS ACTIVITY DETECTED FOR USER user_jane. Score: 95 (HIGH). Reasons: New device detected, New IP detected, High activity frequency...*

5. **Observe Blocker Gate**: Hit the inquiry API:
   `GET /risk/user_jane`
   *Response: score = 95, level = HIGH, otpRequired = true.*

6. **Trigger 2FA Remediation**: User requests and verifies OTP:
   - Call `POST /otp/request` to obtain the code (e.g. `123456`).
   - Call `POST /otp/verify` with the code `123456`.
   - Call `GET /risk/user_jane` again.
   *Observe: otpRequired = false has been cleared. The user is now permitted to proceed!*
# univisions-test
