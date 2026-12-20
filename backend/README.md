# Gym Membership and Class Booking API

## Setup

1. Install Node.js 20 or newer.
2. Create a MongoDB Atlas cluster, create a database user, and allow your development IP address under **Network Access**.
3. If `backend/.env` does not exist, copy `backend/.env.example` to `backend/.env`; otherwise update the existing file. Replace the Atlas URI credentials/cluster/database and set a random `JWT_SECRET` of at least 32 characters. Keep `.env` private.
4. Create Razorpay **Test Mode** API keys in the Razorpay Dashboard and set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `backend/.env`. Never expose or commit the secret. Razorpay Checkout uses the key ID; all order creation and signature verification happen on the backend.
5. From the repository root run `npm install`.
6. Configure `ADMIN_NAME`, `ADMIN_EMAIL`, and a strong `ADMIN_PASSWORD` in `backend/.env`, then provision the first administrator with `npm run create-admin`.
7. Start the app with `npm start` (or `npm --workspace backend run dev`). It listens on port 5000 unless `PORT` is set. You can serve the frontend from that server at `http://localhost:5000/` or run `frontend/` through VS Code Live Server.

The database connection is created by `config/db.js` using `MONGODB_URI`; the server only begins listening after MongoDB connects. Set `CORS_ORIGIN` to a comma-separated list of trusted frontend origins.

## File guide

- `server.js`: loads environment variables, configures Helmet/CORS/JSON parsing, mounts routes and local static frontend assets, exposes the health endpoint, connects the database, and starts the local reminder job.
- `config/db.js`: MongoDB Atlas connection.
- `models/`: Mongoose schemas, references, uniqueness constraints, password hashing, and model validation.
- `controllers/`: request handling and gym business rules.
- `routes/`: endpoint declarations, request validation, and role access.
- `middleware/`: JWT authentication, role authorization, and JSON error handling.
- `utils/asyncHandler.js`, `appError.js`, and `validators.js`: async error forwarding, HTTP errors, and validation responses.
- `utils/receiptGenerator.js`: creates membership receipt JSON; local development also writes a copy with `fs`, while production receipt data is stored in MongoDB for serverless durability. Receipt lookup is scoped to the signed-in member or an administrator.
- `config/razorpay.js`, `controllers/paymentController.js`, and `models/Payment.js`: create server-side Razorpay orders, verify captured payments, and keep an auditable payment-to-membership record.
- `services/membershipService.js`: activates paid memberships and generates their receipts; direct membership grants are restricted to administrators.
- `utils/attendanceExporter.js`: reads monthly attendance and pipes a Readable stream through the `json2csv` Transform; local development writes a CSV file, while Vercel stores the report in MongoDB.
- `jobs/membershipReminder.js`: daily expiration check; a MongoDB unique index prevents duplicate reminders for the same membership on the same date.
- `scripts/createAdmin.js`: provisions an administrator from environment variables; public registration always creates a member.
- `receipts/` and `exports/`: local runtime files. Vercel stores receipts, reports, and reminder records in MongoDB because function filesystems are temporary.
- `test/server.test.js`, `test/receiptGenerator.test.js`, `test/errorMiddleware.test.js`, and `test/razorpayUtils.test.js`: API smoke tests, serverless receipt behavior, payment authorization checks, amount conversion, and Razorpay signature verification.

Plan `duration` is measured in days. Class dates are ISO-8601 dates/timestamps, and class times use 24-hour `HH:mm` in the API server's local timezone. Booking is closed once the class start time has passed.
Membership plans must cost at least ₹1.00. The member checkout amount is calculated from the plan in the backend; the browser cannot choose the amount. Members cannot activate a membership with `POST /api/memberships`—that grant endpoint is admin-only.
Plans are displayed from lowest to highest price, but members may choose any active plan. A member can have only one active membership; they can select another plan after it expires. If a checkout is left pending, the selected plan can be resumed and another checkout is blocked until it is resolved.

## Deploy the complete app on Vercel

The repository root is the Vercel project root. Vercel detects the root `server.js` Express app, serves the frontend copied into `public/` during the build, and routes the same-origin `/api` requests to Express.

In Vercel's **Build and Output Settings**, use:

- **Framework Preset:** Express (or allow Vercel to detect Express)
- **Build Command:** `npm run build`
- **Output Directory:** leave unset / `N/A`
- **Install Command:** `npm install`
- **Root Directory:** repository root (`.`)

Add these environment variables to the Vercel project before deploying:

- `MONGODB_URI`: MongoDB Atlas connection string
- `JWT_SECRET`: a random secret of at least 32 characters
- `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`: use Razorpay Test Mode while testing
- `CRON_SECRET`: random letters and numbers, at least 16 characters; Vercel sends it as a bearer token to the scheduled route
- `CORS_ORIGIN`: your Vercel site origin, for example `https://your-project.vercel.app`

Vercel's daily Cron calls `/api/cron/membership-reminders` at 03:30 UTC (09:00 India Standard Time). Cron runs on production deployments. Do not start `node-cron` as a Vercel background process; it remains enabled only for local `npm start`.

The frontend uses `http://localhost:5000/api` on localhost and same-origin `/api` after deployment. Receipts and attendance CSV reports are stored in MongoDB in production, not on Vercel's temporary filesystem. Monthly CSV reports larger than 12 MiB are rejected to stay below MongoDB's document-size limit.

## Authentication and response format

Register with `POST /api/auth/register` and log in with `POST /api/auth/login`. Both return `{ success, message, data: { user, token } }`. Registration ignores any requested role and creates only members. Send the token on protected requests as `Authorization: Bearer <token>`. `GET /api/auth/profile` returns the authenticated user. Logout is performed by removing the token in the client.

Successful endpoints use `{ success: true, message?, count?, data? }`; failures use `{ success: false, message, errors? }`. Password hashes are excluded from user responses. Roles are `admin`, `trainer`, and `member`. Use the administrator created by the setup script to create trainers, plans, and classes.

## API reference

| Method and path | Access | Purpose |
|---|---|---|
| `POST /api/auth/register` | Public, rate-limited | Register a member (`name`, `email`, `password`, optional `phone`) |
| `POST /api/auth/login` | Public, rate-limited | Login (`email`, `password`) |
| `GET /api/auth/profile` | Any signed-in user | Current profile |
| `GET /api/users`, `GET /api/users/:id` | Admin | List/read users |
| `POST /api/users`, `PUT /api/users/:id`, `DELETE /api/users/:id` | Admin | Manage user accounts |
| `GET /api/plans`, `GET /api/plans/:id` | Public | Browse active plans |
| `POST /api/plans`, `PUT /api/plans/:id`, `DELETE /api/plans/:id` | Admin | Manage plans |
| `POST /api/payments/orders` | Member | Create or resume a Razorpay order for `{ "plan": "<planId>" }` |
| `GET /api/payments/pending` | Member | Return the member's pending checkout plan so the frontend can resume it |
| `POST /api/payments/verify` | Member | Verify Razorpay's `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature`; only then is the membership activated |
| `POST /api/memberships` | Admin | Grant a membership using `{ "user": "<memberId>", "plan": "<planId>" }` |
| `GET /api/memberships`, `GET /api/memberships/my-membership` | Admin or member | List memberships / current member's history |
| `GET /api/memberships/:id/receipt` | Owning member or admin | Retrieve a generated receipt |
| `PUT /api/memberships/:id`, `DELETE /api/memberships/:id` | Admin | Update/delete a membership |
| `GET /api/trainers`, `GET /api/trainers/:id` | Public | Browse trainer profiles |
| `POST /api/trainers`, `PUT /api/trainers/:id`, `DELETE /api/trainers/:id` | Admin | Manage trainer accounts and profiles |
| `GET /api/classes`, `GET /api/classes/:id` | Public | Browse classes |
| `GET /api/classes/my-classes` | Trainer | View assigned classes |
| `POST /api/classes`, `PUT /api/classes/:id`, `DELETE /api/classes/:id` | Admin | Manage classes |
| `POST /api/bookings`, `GET /api/bookings/my-bookings` | Member | Book / view personal bookings |
| `GET /api/bookings` | Admin or trainer | View bookings / registered members (trainer results are limited to assigned classes) |
| `PUT /api/bookings/:id/cancel` | Owning member or admin | Cancel a booking |
| `DELETE /api/bookings/:id` | Admin | Delete a booking |
| `POST /api/attendance` | Assigned trainer | Record a booked member as `present` or `absent` |
| `GET /api/attendance` | Admin or trainer | View all / assigned-class attendance |
| `GET /api/attendance/my-attendance` | Member | View personal attendance |
| `GET /api/attendance/report?year=2026&month=1` | Admin | Generate monthly CSV and return its download URL |
| `GET /api/attendance/report/:filename` | Admin | Download a generated report |
| `GET /api/cron/membership-reminders` | Vercel Cron only | Check expiring memberships; requires `Authorization: Bearer <CRON_SECRET>` |
| `GET /api/status` | Public | Health/status JSON |

Class listing supports `search` (or `name`), `trainer`, `date` (one calendar day), `intensity` (`low`, `medium`, `high`), and `sort` (`date`, `date-desc`, `capacity`, `available`). Capacity sorting orders by available places, highest first.

## Postman walkthrough

Set collection variables `baseUrl` to `http://localhost:5000` and `token` to an empty value. For protected requests use **Bearer Token** with `{{token}}`.

1. `GET {{baseUrl}}/api/status`; expect the documented success JSON.
2. `POST {{baseUrl}}/api/auth/login` with the administrator email/password. Copy `data.token` into `token`.
3. As admin, `POST /api/trainers` with JSON such as:
   ```json
   {
     "name": "Alex Trainer",
     "email": "alex@example.com",
     "password": "TrainerPass123",
     "specialization": "Strength",
     "experience": 4,
     "availability": ["Monday", "Wednesday"]
   }
   ```
   Save `data.trainer._id`.
4. Create a plan with `POST /api/plans`, for example `{"name":"Monthly","price":49.99,"duration":30,"features":["Gym access"]}`. Save `data.plan._id`.
5. Create a future class with `POST /api/classes`, passing the trainer ID, a future ISO `date`, `startTime`, `endTime`, and `capacity`. Save `data.gymClass._id`.
6. Register a member using `POST /api/auth/register`; save that token separately. Log in as the member and use `POST /api/payments/orders` with `{"plan":"<planId>"}` to create an order. Complete Checkout on `http://127.0.0.1:5500/plans.html` using Razorpay test credentials; the frontend sends the Checkout response to `/api/payments/verify`. The membership and JSON receipt are created only after the backend verifies the signature and confirms the captured amount.
7. As admin, a membership may be granted manually with `POST /api/memberships` and `{"user":"<memberId>","plan":"<planId>"}`. Members cannot use this endpoint to bypass payment.
8. As the member, `POST /api/bookings` with `{"gymClass":"<classId>"}`. Verify it appears in `GET /api/bookings/my-bookings`. Repeating the request should return a conflict rather than double-book; `PUT /api/bookings/<bookingId>/cancel` restores class capacity.
9. Log in as the trainer account and `POST /api/attendance` with `{"member":"<memberId>","gymClass":"<classId>","status":"present"}`. Only the trainer assigned to that class can record attendance. Use `GET /api/attendance` for assigned-class records.
10. As admin, generate a CSV with `GET /api/attendance/report?year=2026&month=1`, then request the returned `downloadUrl`. For the receipt, as the member call `GET /api/memberships/<membershipId>/receipt`; trying another member's membership returns 404.

Use **Tests** in Postman to assert `pm.response.to.have.status(200)` for successful GET requests. Validation errors return 400, unauthenticated requests 401, forbidden roles 403, missing resources 404, and duplicate/conflicting operations 409.

Run `npm test` for the HTTP smoke tests. Full member-to-class flows require a reachable Atlas database and the administrator/member/trainer accounts described above.
