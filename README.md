# Virtual Classroom

A browser-based virtual classroom: teachers schedule classes, students join a live video room, and the teacher can see who attended. Built with React, Node.js/Express, MongoDB, JWT, WebRTC and Socket.io.

## Features

- Sign up and log in as a **teacher** or **student** (JWT, passwords hashed with bcrypt)
- Role-based access: only teachers (and admins) can schedule or delete classes
- **Subjects and enrollment**: a teacher creates a subject and shares its 6-character code, or adds students by email. Students only see and join classes of subjects they are enrolled in
- **Sound devices and full screen**: mute the speaker, choose a Bluetooth headset, microphone or speaker during the class, and open the large video in full screen on any device
- **Class link**: in a live class the teacher copies a link for students. It asks them to log in or sign up, enrolls them in the subject and opens the class. Making a new subject code stops old links from enrolling anyone
- **Today dashboard**: the day's classes with the live one highlighted, plus coming up and earlier classes
- Live video room: large main speaker, camera, microphone, screen sharing, text chat, raise hand, people list, private notes (saved in the browser)
- Automatic **attendance**: a student is recorded when they join a class; the teacher sees who joined and which enrolled students did not
- Join without a camera or microphone, light and dark mode, and a layout for phones
- **Teacher invitations**: the admin enters a teacher's email and the website sends a link; the teacher chooses a password and is logged in. The link works once and for 14 days. The admin can also remove a teacher and choose who takes over their subjects
- Limits on wrong passwords, join codes and invitation links, and on fast chat messages
- Rooms of up to 6 people (WebRTC mesh; the server only relays signaling messages)

## How it works

```
Browser A  <------ WebRTC video/audio (direct) ------>  Browser B
    |                                                      |
    +----------- Socket.io (signaling, chat) ---- Node/Express server ---- MongoDB
```

1. A user joins a room. The server replies with the list of people already in it.
2. The newcomer sends a WebRTC offer to each of them; they answer. The server only forwards these messages.
3. Video and audio then flow directly between browsers.

## Run it in VS Code

### 1. Install the tools (one time)

- [Node.js](https://nodejs.org) 22.12 or newer (LTS is fine)
- MongoDB, either of:
  - **MongoDB Atlas** (free cloud database, no install): create a free cluster and copy its connection string, or
  - **MongoDB Community Server** installed locally (connection string `mongodb://127.0.0.1:27017/virtual-classroom`)

### 2. Open the project

In VS Code: **File > Open Folder** and choose the `virtual-classroom` folder. Open the terminal with **Ctrl + `**.

### 3. Set up the server settings

Copy `server/.env.example` to `server/.env`:

```
cd server
copy .env.example .env        # Windows
# cp .env.example .env        # macOS / Linux
cd ..
```

Open `server/.env` and set:

- `MONGO_URI` to your Atlas or local connection string
- `JWT_SECRET` to long random text. This makes one: `node -p "crypto.randomBytes(32).toString('hex')"`

### 4. Install and start

```
npm run setup
npm run dev
```

This starts the server on port 5000 and the website on port 5173. Open **http://localhost:5173**.

### 5. Try it

1. Sign up as a **teacher**, add a subject and note its code. Then schedule a class for it that starts now.
2. Open a private window and sign up as a **student**. Enter the subject code and click **Enroll**.
3. Click **Join class** in both windows. Allow the camera and microphone. You should see each other.
4. As the teacher, click **Attendance** on the class to see the student's name.

Tip: `localhost` works with the camera. To test with a phone or another computer, the page must be served over **HTTPS**, which browsers require for camera access (deploying to Render does this for you).

## Put it online (Render and GitHub Pages)

GitHub Pages shows the website and Render runs the server behind it. GitHub Pages cannot run a server itself.

**The server.** `render.yaml` holds the settings.

1. In Render, choose **New > Blueprint** and connect this repository.
2. When asked for `MONGO_URI`, enter your Atlas connection string.
3. In Render, open the service's **Connect** menu and copy the **Outbound** addresses. Add them in Atlas under **Network Access**.
4. To become the admin, sign up on the website as a student. Then set `ADMIN_EMAIL` to that email on the service's **Environment** page in Render, and log in again after it restarts. The admin invites each teacher by email in the **Teachers** tab.
5. To let the website send those emails, make a free account at [Brevo](https://www.brevo.com), verify a sender address and create an API key. Set `BREVO_API_KEY` and `MAIL_FROM` (the sender address) in Render. Without them, the admin copies the link and sends it.

**The website.** `.github/workflows/pages.yml` publishes it after every push.

1. On GitHub, open **Settings > Pages** and set the source to **GitHub Actions**.
2. Open **Settings > Secrets and variables > Actions > Variables** and add `SERVER_URL` with your Render address.
3. Open **Actions > Publish website** and choose **Run workflow**.

If you copy this project, change `CLIENT_ORIGIN` in `render.yaml` to your own GitHub Pages address.

## Project structure

```
virtual-classroom/
  server/
    src/index.js            Express app, MongoDB connection, Socket.io
    src/signaling.js        Room joining, WebRTC signaling, chat, raise hand, attendance
    src/routes/auth.js      Register, login
    src/routes/classes.js   Schedule, delete, attendance list
    src/routes/subjects.js  Subjects, join codes, enrolled students
    src/access.js           Who may see and join a class
    src/middleware/auth.js  JWT check and role check
    src/models/             User, Subject, Class, Attendance, AgentRun
  client/
    src/App.jsx             Routing
    src/pages/Login.jsx     Sign up / log in
    src/pages/Dashboard.jsx Today's classes, schedule, teacher tools
    src/pages/Room.jsx      Live video room (WebRTC)
    src/components/         Icons, subject and enrollment sections
    src/ui/                 Interface pieces from affectUI (MIT licence, see src/ui/LICENSE)
    src/assets/             The classroom pictures on the login page, made in Blender
    src/components/ClassTimePicker.jsx  The calendar for class times, from Astryx (MIT licence)
    src/media.js            Camera and microphone, with stand-ins for people without them
    src/theme.js            Light and dark mode
    src/format.js           Dates, times and class status
    src/styles.css          Colours, fonts and layout
```

## API

| Method | Path | Who | What |
|---|---|---|---|
| POST | /api/auth/register | anyone | Create account (teacher or student) |
| POST | /api/auth/login | anyone | Log in, returns a JWT |
| GET | /api/subjects | logged in | Own subjects (teacher) or enrolled subjects (student) |
| POST | /api/subjects | teacher, admin | Create a subject with a join code |
| POST | /api/subjects/join | student | Enroll with a code |
| POST | /api/subjects/:id/students | subject teacher, admin | Add a student by email |
| DELETE | /api/subjects/:id/students/:studentId | subject teacher, admin | Remove a student; the code stops working for them |
| POST | /api/subjects/:id/code | subject teacher, admin | Replace the join code |
| DELETE | /api/subjects/:id | subject teacher, admin | Delete a subject that has no classes |
| GET | /api/teachers | admin | List teachers and open invitations |
| POST | /api/teachers/invites | admin | Email a one-time link to a new teacher |
| DELETE | /api/teachers/invites/:id | admin | Cancel an invitation |
| DELETE | /api/teachers/:id | admin | Remove a teacher; `handTo` names the teacher who takes over, otherwise the admin does |
| POST | /api/classes with `forTeachers` | admin | Schedule a class only teachers can see and join |
| GET | /api/classes | logged in | List the classes you may see |
| POST | /api/classes | subject teacher, admin | Schedule a class for a subject |
| DELETE | /api/classes/:id | class teacher, admin | Delete a class |
| GET | /api/classes/:id/attendance | class teacher, admin | See who attended |

## Ideas to extend (good for your resume)

- Shared whiteboard (draw events over Socket.io or a canvas data channel)
- Recording with the browser MediaRecorder API
- Unit and API tests with Jest and Supertest
- TURN server so calls work behind strict firewalls
- Admin panel to manage users

## Known limits

- Mesh WebRTC does not scale past a handful of people. Larger classes need an SFU such as LiveKit or mediasoup.
- Only a public STUN server is configured, so some networks will fail to connect without a TURN server.
- Classes created before subjects were added have no subject. They stay visible and open to everyone; delete them when they are no longer needed.

## Multi-agent class insights (first integrated workflow)

The server now includes a small, auditable agent workflow for teachers/admins. From the dashboard, use **Insights** on a class to run these agents in sequence:

1. **Class Context Agent** loads the class, its recorded attendance, and the students enrolled in its subject.
2. **Attendance Analysis Agent** calculates attendance counts and a rate against the enrolled students.
3. **Report Quality Agent** checks required fields and adds interpretation notes before returning the report.

The orchestrator passes each agent's output to the next, records each step in MongoDB (`AgentRun`), retries transient failures up to two times with exponential backoff, and records failed runs. The endpoint is `POST /api/classes/:id/insights`; it uses the existing JWT and teacher/admin authorization and only allows the class teacher (or an admin) to run it.

**Important scope note:** this first workflow is deterministic and database-backed; it does not call an external LLM. Attendance is compared with the students enrolled at the time the report is made. Old classes without a subject are compared with all student accounts, and the report says so. The architecture is ready for additional allow-listed agents, but no agent is allowed to execute arbitrary tools or code.

Run the agent tests with:

```
npm run test:agents
```
