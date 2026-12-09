# QuizCraft — Smart Quiz & Mock Test Maker

QuizCraft is a full-stack student quiz and mock test platform focused on **Data Structures Using C**, built with React, Vite, Express, and SQLite.

---

## Features

1. **Verified Student Authentication & Real OTP Delivery**:
   - Separate Login, Signup, and Forgot/Reset Password pages (`/login`, `/signup`, `/reset-password`).
   - Login with either registered **Email Address** or **Mobile Number** (`+91` or 10-digit Indian numbers) and `bcryptjs`-hashed passwords.
   - Backend-generated 6-digit **Email OTP** via Nodemailer SMTP and **Mobile SMS OTP** via **MSG91**, **Fast2SMS**, or **Twilio**.
   - 5-minute OTP expiry, 60-second resend cooldown, max 5 attempts, single-use HMAC-SHA256 hashed OTP storage, and rate-limited auth endpoints.
   - 6-digit OTP input boxes with paste & auto-focus support plus inline email/mobile correction during verification.
2. **Persistent SQLite Storage**:
   - User accounts, profiles, tracked sessions, quiz attempts, in-progress active quizzes, scores, preferences, and activity notifications are stored in SQLite (`server/data/quizcraft.db`) keyed by authenticated user ID.
3. **Quiz Engine & Question Bank**:
   - **131+ verified questions** across 8 core topics (Arrays, C Programming & Pointers, Linked Lists, Stacks, Queues & Circular Queues, Trees & BST, Graphs & Algorithms, Time & Space Complexity).
   - Supports quizzes of **any size starting from 1 question** (no minimum-5 restriction).
   - Direct source filtering including **NPTEL**, **OpenDSA**, **GeeksforGeeks**, **LeetCode**, and **HackerRank**.
4. **Independent Performance Analytics**:
   - **Topic-wise Performance**: per-topic attempted, correct, incorrect, accuracy %, and topic diagnostics.
   - **Time-wise Performance**: daily, weekly, and monthly trend breakdowns plus chronological score/accuracy chart.
   - **Recent Attempts**: chronological attempt log with full question-by-question answer review.

---

## Setup & Deployment Configuration

### Prerequisites
- Node.js v24+ (uses built-in `node:sqlite`)
- npm

### 1. Environment Variables
Copy `.env.example` to `.env` (never commit `.env`):
```bash
cp .env.example .env
```

#### Email Provider (Gmail App Password or Brevo)
- **Gmail**: Enable 2-Step Verification on your Google Account, generate a 16-character **App Password**, and configure:
  - `EMAIL_HOST=smtp.gmail.com`
  - `EMAIL_PORT=587`
  - `EMAIL_SECURE=false`
  - `EMAIL_USER=your-address@gmail.com`
  - `EMAIL_PASS=your-16-char-app-password`
  - `EMAIL_FROM=QuizCraft <your-address@gmail.com>`
- **Brevo (Sendinblue)**: `EMAIL_HOST=smtp-relay.brevo.com`, `EMAIL_PORT=587`, with your Brevo SMTP login & key.

#### Mobile SMS Provider (India `+91`)
Set `SMS_PROVIDER` to one of:
1. **MSG91 (`SMS_PROVIDER=msg91`)**: Configure `SMS_API_KEY` (MSG91 Auth Key), `SMS_TEMPLATE_ID` (DLT-approved OTP template ID), and `SMS_SENDER_ID` (6-char DLT-approved header). *Note: Sending SMS to Indian numbers requires TRAI DLT entity/template registration and wallet credits.*
2. **Fast2SMS (`SMS_PROVIDER=fast2sms`)**: Configure `SMS_API_KEY` and `FAST2SMS_ROUTE=otp` (or `dlt` with `SMS_SENDER_ID` and `SMS_TEMPLATE_ID`). *Note: Fast2SMS requires KYC/website verification and wallet balance for transactional/OTP routes.*
3. **Twilio (`SMS_PROVIDER=twilio`)**: Configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`. *Note: Twilio trial accounts can only send SMS to verified caller IDs until upgraded.*

#### Production Hosting Variables (Render)
- `NODE_ENV=production`
- `FRONTEND_URL=https://quizcraft-p4dp.onrender.com`
- `CLIENT_URL=https://quizcraft-p4dp.onrender.com` (optional alias)
- `CORS_ORIGINS=https://quizcraft-p4dp.onrender.com` (comma-separated for multiple origins)
- `VITE_API_BASE_URL=/api` (for single full-stack Render service; or `https://your-backend-service.onrender.com/api` if frontend is deployed as a separate Render Static Site)
- `JWT_SECRET` and `OTP_SECRET`: strong unique random secrets
- `DATABASE_URL=./server/data/quizcraft.db` (or a Render Persistent Disk path like `/var/data/quizcraft.db`)

### 2. Commands
```bash
# Install dependencies
npm install

# Development (Express API on port 5000 + Vite on port 5173)
npm run dev

# Production build & start
npm run build
npm start

# Linter & Tests
npm run lint
npm test
```
