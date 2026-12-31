/**
 * Fills an EMPTY database with fictional demo data.
 *
 *   MONGODB_URI=... ADMIN_PASSWORD=... JURY_PASSWORD=... TEAM_PASSWORD=... node scripts/seed-demo.js
 */
const mongoose = require("mongoose");
const { hash } = require("bcryptjs");

const need = (key) => {
  if (!process.env[key]) throw new Error(`Missing ${key}`);
  return process.env[key];
};

const TEAMS = [
  ["Darul Hifz Kozhikode", "Kozhikode", "#D97706"],
  ["Noorul Quran Malappuram", "Malappuram", "#059669"],
  ["Markaz Hifz Kannur", "Kannur", "#2563EB"],
  ["Firdaus Academy Thrissur", "Thrissur", "#7C3AED"],
  ["Al Huda Wayanad", "Wayanad", "#DC2626"],
  ["Rahma Institute Palakkad", "Palakkad", "#0891B2"],
];
const FIRST = ["Adil", "Bilal", "Dawood", "Ehsan", "Fahad", "Ghazi", "Haris", "Idris", "Jabir", "Kamil", "Luqman", "Marwan"];
const LAST = ["Rahman", "Kareem", "Saleem", "Hakeem", "Naseer", "Basheer"];
// name, section, type, on stage, candidates per team
const PROGRAMS = [
  ["Hifz 5 Juz", "hifz", "single", true, 1],
  ["Hifz 15 Juz", "hifz", "single", true, 1],
  ["Hifz 30 Juz", "hifz", "single", true, 1],
  ["Qirath Junior", "junior", "single", true, 1],
  ["Adhan Junior", "junior", "single", true, 1],
  ["Arabic Calligraphy Junior", "junior", "single", false, 1],
  ["Malayalam Speech Junior", "junior", "single", true, 1],
  ["Qirath Senior", "senior", "single", true, 1],
  ["Tajweed Test Senior", "senior", "single", false, 1],
  ["Arabic Speech Senior", "senior", "single", true, 1],
  ["Essay Writing Senior", "senior", "single", false, 1],
  ["Nasheed Senior", "senior", "single", true, 1],
  ["Group Nasheed", "general", "group", true, 3],
  ["Quran Quiz", "general", "group", true, 2],
  ["Burda Recital", "general", "group", true, 4],
  ["Wall Magazine", "general", "group", false, 3],
];
const APPROVED = [0, 1, 3, 4, 5, 7, 8, 9, 12, 13];
const PENDING = [6, 14];
const PHOTOS = [
  ["1609599006353-e629aaabfeae", "Holy Quran"],
  ["1542816417-0983c9c9ad53", "Quran and Flowers"],
  ["1591604129939-f1efa4d9f7fa", "Masjid an-Nabawi"],
  ["1564769625905-50e93615e769", "Kaaba"],
  ["1585036156171-384164a8c675", "Quran Pages"],
];
// Must match src/lib/scoring.ts
const BASE = { single: [5, 3, 1], group: [10, 8, 6] };
const BONUS = { A: 5, B: 3, C: 1 };

async function main() {
  const passwords = await Promise.all(
    ["ADMIN_PASSWORD", "JURY_PASSWORD", "TEAM_PASSWORD"].map((key) => hash(need(key), 10)),
  );
  const [adminHash, juryHash, teamHash] = passwords;
  await mongoose.connect(need("MONGODB_URI"), { dbName: process.env.MONGODB_DB ?? "fest_app" });
  const db = mongoose.connection.db;

  for (const name of ["teams", "students", "programs", "adminsettings"]) {
    if (await db.collection(name).countDocuments()) {
      throw new Error(`Collection "${name}" is not empty; refusing to seed.`);
    }
  }

  const now = Date.now();
  const ago = (minutes) => new Date(now - minutes * 60_000).toISOString();
  const stamp = (doc) => ({ createdAt: new Date(now), updatedAt: new Date(now), ...doc });

  const teams = TEAMS.map(([name, district, color], i) => ({
    id: `team-${i + 1}`,
    name,
    leader: `Ustad ${FIRST[i + 4]} ${LAST[i]}`,
    leader_photo: `/img/jury${(i % 4) + 1}.webp`,
    color,
    description: `${name} (demo team)`,
    contact: `team${i + 1}@example.com`,
    total_points: 0,
    portal_password: teamHash,
    place: district,
    district,
  }));
  const students = teams.flatMap((team, t) =>
    Array.from({ length: 10 }, (_, s) => ({
      id: `student-${t + 1}-${s + 1}`,
      name: `${FIRST[(t * 2 + s) % 12]} ${LAST[(t + s) % 6]}`,
      team_id: team.id,
      chest_no: String((t + 1) * 100 + s + 1),
      total_points: 0,
      badge_uid: `DEMO${String(t * 10 + s + 1).padStart(4, "0")}`,
      category: s < 5 ? "junior" : "senior",
    })),
  );
  const programs = PROGRAMS.map(([name, section, type, stage, candidateLimit], i) => ({
    id: `program-${i + 1}`, name, section, type, stage, candidateLimit,
  }));
  const juries = ["Usthad Salim Demo", "Usthad Yusuf Demo", "Usthad Zakariya Demo"].map((name, i) => ({
    id: `jury-${i + 1}`, name, password: juryHash, avatar: `/img/jury${i + 1}.webp`,
  }));

  const registrations = programs.flatMap((program, p) =>
    teams.flatMap((team) => {
      const pool = students.filter(
        (s) => s.team_id === team.id && (!["junior", "senior"].includes(program.section) || s.category === program.section),
      );
      return Array.from({ length: program.candidateLimit }, (_, c) => {
        const student = pool[(p + c) % pool.length];
        return {
          id: `reg-${program.id}-${student.id}`,
          programId: program.id,
          programName: program.name,
          studentId: student.id,
          studentName: student.name,
          studentChest: student.chest_no,
          teamId: team.id,
          teamName: team.name,
          timestamp: ago(3 * 1440),
        };
      });
    }),
  );

  const buildResult = (p, status, minutes) => {
    const program = programs[p];
    const jury = juries[p % juries.length];
    const entries = [0, 1, 2].map((rank) => {
      const team = teams[(p * 5 + rank * (p % 2 ? 1 : 2)) % teams.length];
      const grade = ["A", rank === 1 && p % 2 ? "A" : "B", p % 3 ? "B" : "C"][rank];
      const registration = registrations.find((r) => r.programId === program.id && r.teamId === team.id);
      return {
        position: rank + 1,
        ...(program.type === "single" ? { student_id: registration.studentId } : {}),
        team_id: team.id,
        grade,
        score: BASE[program.type][rank] + BONUS[grade],
      };
    });
    return {
      id: `result-${p + 1}`, program_id: program.id, jury_id: jury.id, submitted_by: jury.name,
      submitted_at: ago(minutes), entries, penalties: [], status,
    };
  };
  const approved = APPROVED.map((p, i) => buildResult(p, "approved", (APPROVED.length - i) * 45));
  const pending = PENDING.map((p, i) => buildResult(p, "pending", 20 - i * 10));
  for (const entry of approved.flatMap((result) => result.entries)) {
    teams.find((t) => t.id === entry.team_id).total_points += entry.score;
    if (entry.student_id) students.find((s) => s.id === entry.student_id).total_points += entry.score;
  }

  const poll = (id, question, options, active) => ({
    id, question, active, createdAt: ago(300),
    options: options.map(([text, votes], i) => ({ id: `${id}-${i + 1}`, text, votes })),
  });
  const upcoming = programs.filter((_, i) => !APPROVED.includes(i) && !PENDING.includes(i));

  const data = {
    teams,
    students,
    programs,
    juries,
    programregistrations: registrations,
    assignedprograms: programs.map((program, p) => ({
      program_id: program.id,
      jury_id: juries[p % juries.length].id,
      status: APPROVED.includes(p) ? "completed" : PENDING.includes(p) ? "submitted" : "pending",
    })),
    results_approved: approved,
    results_pending: pending,
    livescores: teams.map((team) => ({ team_id: team.id, total_points: team.total_points })),
    registrationschedules: [{ key: "global", startDateTime: ago(7 * 1440), endDateTime: ago(-30 * 1440) }],
    adminsettings: [{ username: "admin", password: adminHash }],
    notifications: approved.slice(-5).map((result) => {
      const program = programs.find((p) => p.id === result.program_id);
      return {
        id: `notification-${result.id}`, type: "result_published", title: "Result Published",
        message: `Results for ${program.name} are now available`, programId: program.id,
        programName: program.name, resultId: result.id, read: false, createdAt: result.submitted_at,
      };
    }),
    polls: [
      poll("poll-1", "Which event are you most excited for?", [["Hifz 30 Juz", 42], ["Group Nasheed", 31], ["Quran Quiz", 18]], true),
      poll("poll-2", "How was the opening ceremony?", [["Excellent", 57], ["Good", 21], ["Average", 4]], false),
    ],
    predictionevents: upcoming.slice(0, 2).map((program, i) => ({
      id: `prediction-${i + 1}`, programId: program.id, programName: program.name,
      question: `Who will win ${program.name}?`, options: teams.map((t) => ({ id: t.id, label: t.name })),
      deadline: ago(-7 * 1440), status: "open", points: 10, createdAt: ago(120),
    })),
    galleries: PHOTOS.map(([id, label], i) => ({
      id: `gallery-${i + 1}`, url: `https://images.unsplash.com/photo-${id}?w=1200&q=80`, label,
    })),
    studentregistries: students.map((s) => ({ uid: s.badge_uid, name: s.name })),
    instituteregistries: teams.map((t) => ({ name: t.name, shortName: t.district })),
  };

  for (const [name, docs] of Object.entries(data)) {
    await db.collection(name).insertMany(docs.map(stamp));
    console.log(`${name}: ${docs.length}`);
  }
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
