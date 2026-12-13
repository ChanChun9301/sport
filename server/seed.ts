import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { createUserWithRole, usernameSchema } from "./auth";
import { db } from "./db";

const ALL_SPORTS = ["voleybol", "mini_futbol", "shashka", "kusht", "stol_tennis"];
const ALL_SPORTS_JSON = JSON.stringify(ALL_SPORTS);

const UNIFIED_CLUBS = [
  { name: "Nesil", coach: "Myrat Berdiýew", logo: "/logos/nesil.svg", rating: 1240, desc: "Institutyň köptaraply öňdebaryjy sport kluby" },
  { name: "Sanly Tehnologiýa", coach: "Guwanç Saparow", logo: "/logos/sanly.svg", rating: 1210, desc: "Sanly tehnologiýalar fakultetiniň ýygyndysy" },
  { name: "Energetika", coach: "Döwran Nazarow", logo: "/logos/energetika.svg", rating: 1185, desc: "Energetika fakultetiniň sport topary" },
  { name: "Oguzhan FK", coach: "Serdar Ataýew", logo: "/logos/oguzhan.svg", rating: 1160, desc: "Oguzhan sport kluby" },
  { name: "Altyn Asyr", coach: "Söhbet Garryýew", logo: "/logos/altyn-asyr.svg", rating: 1140, desc: "Altyn Asyr fakultetara ýygyndysy" },
  { name: "Berkarar", coach: "Kemal Durdyýew", logo: "/logos/berkarar.svg", rating: 1115, desc: "Berkarar ýaşlar sport kluby" },
  { name: "Hazar", coach: "Wepa Mämmedow", logo: "/logos/hazar.svg", rating: 1090, desc: "Hazar sport jemgyýeti" },
  { name: "Ýaşlyk", coach: "Rüstem Rejepow", logo: "/logos/yaslyk.svg", rating: 1070, desc: "Ýaşlyk talyplar kluby" },
];

export async function seedInitialData() {
  const userCount = (db.prepare("SELECT COUNT(*) AS n FROM auth_users").get() as { n: number }).n;
  let adminId = "";
  let playerId = "";

  if (userCount === 0) {
    const envAdminUser = process.env.ADMIN_USERNAME;
    const envAdminPass = process.env.ADMIN_PASSWORD;
    if (envAdminUser && envAdminPass) {
      const parsedUser = usernameSchema.safeParse(envAdminUser);
      const username = parsedUser.success ? parsedUser.data : "admin";
      const { id } = createUserWithRole({
        username,
        full_name: process.env.ADMIN_FULL_NAME || username,
        password_hash: await bcrypt.hash(envAdminPass, 10),
        role: "admin",
        faculty: "Sport bölümi",
      });
      adminId = id;
    } else {
      const { id } = createUserWithRole({
        username: "admin",
        full_name: "Baş Administrator",
        password_hash: await bcrypt.hash("admin123", 10),
        role: "admin",
        faculty: "Sport bölümi",
      });
      adminId = id;

      createUserWithRole({
        username: "trener",
        full_name: "Myrat Berdiýew",
        password_hash: await bcrypt.hash("trener123", 10),
        role: "coach",
        faculty: "Sanly tehnologiýalar fakulteti",
      });

      const p = createUserWithRole({
        username: "oyuncy",
        full_name: "Maksat Geldiýew",
        password_hash: await bcrypt.hash("oyuncy123", 10),
        role: "player",
        faculty: "Energetika fakulteti",
      });
      playerId = p.id;
    }
  } else {
    const firstAdmin = db
      .prepare("SELECT user_id FROM user_roles WHERE role = 'admin' LIMIT 1")
      .get() as { user_id: string } | undefined;
    const firstPlayer = db
      .prepare("SELECT user_id FROM user_roles WHERE role = 'player' LIMIT 1")
      .get() as { user_id: string } | undefined;
    const firstUser = db.prepare("SELECT id FROM auth_users LIMIT 1").get() as { id: string } | undefined;
    adminId = firstAdmin?.user_id ?? firstUser?.id ?? "";
    playerId = firstPlayer?.user_id ?? adminId;
  }

  if (!adminId) {
    const anyUser = db.prepare("SELECT id FROM auth_users LIMIT 1").get() as { id: string } | undefined;
    adminId = anyUser?.id ?? "";
  }
  if (!playerId) {
    playerId = adminId;
  }

  let nesilId = (db.prepare("SELECT id FROM teams WHERE lower(name) = 'nesil' LIMIT 1").get() as { id: string } | undefined)?.id;
  const teamCount = (db.prepare("SELECT COUNT(*) AS n FROM teams").get() as { n: number }).n;

  if (teamCount === 0) {
    const tx = db.transaction(() => {
      const clubIds: string[] = [];
      for (const c of UNIFIED_CLUBS) {
        const id = crypto.randomUUID();
        clubIds.push(id);
        db.prepare(
          `INSERT INTO teams (id, name, sport, sports, description, rating, coach_id, created_by, logo_url, coach_name)
           VALUES (?, ?, 'all', ?, ?, ?, ?, ?, ?, ?)`,
        ).run(id, c.name, ALL_SPORTS_JSON, c.desc, c.rating, adminId, adminId, c.logo, c.coach);
      }
      nesilId = clubIds[0];

      const samplePlayers = [
        // Nesil — across ALL 5 sports!
        { teamId: clubIds[0], sport: "voleybol", full_name: "Maksat Geldiýew", num: 7, pos: "Hüjümçi", grp: "NS-301", rating: 1290, faculty: "Sanly tehnologiýalar fakulteti", birth_year: 2004, height_cm: 189, weight_kg: 79, seasons_played: "2023/2024 – 2025/2026", bio: "2024/2025 möwsüminiň MVP-si, esasy hüjümçi." },
        { teamId: clubIds[0], sport: "mini_futbol", full_name: "Didar Durdyýew", num: 10, pos: "Hüjümçi", grp: "NS-302", rating: 1310, faculty: "Sanly tehnologiýalar fakulteti", birth_year: 2003, height_cm: 178, weight_kg: 72, seasons_played: "2022/2023 – 2025/2026", bio: "Möwsümiň iň gowy bombardiri, toparyň kapitany." },
        { teamId: clubIds[0], sport: "shashka", full_name: "Aýna Öwezowa", num: 1, pos: "1-nji tagta", grp: "NS-201", rating: 1275, faculty: "Ykdysadyýet fakulteti", birth_year: 2005, height_cm: 166, weight_kg: 55, seasons_played: "2024/2025 – 2025/2026", bio: "Institutyň zenanlar şaşka birinjiliginiň ýeňijisi." },
        { teamId: clubIds[0], sport: "kusht", full_name: "Gurban Myradow", num: 2, pos: "Ussat", grp: "NS-401", rating: 1340, faculty: "Inženerçilik fakulteti", birth_year: 2003, height_cm: 176, weight_kg: 70, seasons_played: "2022/2023 – 2025/2026", bio: "Ýeňlişsiz küşt çempiony." },
        { teamId: clubIds[0], sport: "stol_tennis", full_name: "Selim Hojageldiýew", num: 4, pos: "Ýekelik", grp: "NS-205", rating: 1220, faculty: "Sanly tehnologiýalar fakulteti", birth_year: 2005, height_cm: 175, weight_kg: 68, seasons_played: "2024/2025 – 2025/2026", bio: "Çalt hüjüm usuly bilen tapawutlanýar." },

        // Sanly Tehnologiýa
        { teamId: clubIds[1], sport: "voleybol", full_name: "Süleýman Annabaýew", num: 12, pos: "Pas beriji", grp: "ST-302", rating: 1240, faculty: "Sanly tehnologiýalar fakulteti", birth_year: 2004, height_cm: 184, weight_kg: 76, seasons_played: "2023/2024 – 2025/2026", bio: "Oýun gurnaýjy we tapgyryň iň gowy pas berijisi." },
        { teamId: clubIds[1], sport: "shashka", full_name: "Merjen Kakaýewa", num: 1, pos: "1-nji tagta", grp: "ST-204", rating: 1215, faculty: "Sanly tehnologiýalar fakulteti", birth_year: 2005, height_cm: 164, weight_kg: 54, seasons_played: "2024/2025 – 2025/2026", bio: "Şaşka boýunça ýokary reýtingli oýunçy." },
        { teamId: clubIds[1], sport: "kusht", full_name: "Batyr Amanow", num: 3, pos: "Tagta oýunçy", grp: "ST-305", rating: 1260, faculty: "Kiberhowpsuzlyk fakulteti", birth_year: 2004, height_cm: 180, weight_kg: 74, seasons_played: "2023/2024 – 2025/2026", bio: "Küşt boýunça bürünç medal eýesi." },

        // Energetika
        { teamId: clubIds[2], sport: "voleybol", full_name: "Arslan Hudaýberdiýew", num: 4, pos: "Blokçy", grp: "EN-201", rating: 1205, faculty: "Energetika fakulteti", birth_year: 2005, height_cm: 192, weight_kg: 82, seasons_played: "2024/2025 – 2025/2026", bio: "Merkezi blokçy." },
        { teamId: clubIds[2], sport: "kusht", full_name: "Kemal Öwezow", num: 1, pos: "1-nji tagta", grp: "EN-303", rating: 1230, faculty: "Energetika fakulteti", birth_year: 2004, height_cm: 177, weight_kg: 71, seasons_played: "2023/2024 – 2025/2026", bio: "Toparyň esasy küşt oýunçysy." },
        { teamId: clubIds[2], sport: "stol_tennis", full_name: "Merdan Ataýew", num: 8, pos: "Ýekelik", grp: "EN-202", rating: 1190, faculty: "Energetika fakulteti", birth_year: 2005, height_cm: 174, weight_kg: 66, seasons_played: "2024/2025 – 2025/2026", bio: "Ýekelik we jübüt oýunlaryň gatnaşyjysy." },

        // Oguzhan FK
        { teamId: clubIds[3], sport: "mini_futbol", full_name: "Eziz Meredow", num: 1, pos: "Derwezeban", grp: "OG-401", rating: 1225, faculty: "Inžener-mehanika fakulteti", birth_year: 2003, height_cm: 186, weight_kg: 80, seasons_played: "2022/2023 – 2025/2026", bio: "Toparyň tejribeli derwezebany." },
        { teamId: clubIds[3], sport: "shashka", full_name: "Läle Saparowa", num: 2, pos: "1-nji tagta", grp: "OG-102", rating: 1180, faculty: "Ykdysadyýet fakulteti", birth_year: 2006, height_cm: 165, weight_kg: 53, seasons_played: "2025/2026", bio: "Ýaş geljegi uly şaşkaçy." },

        // Altyn Asyr
        { teamId: clubIds[4], sport: "mini_futbol", full_name: "Begenç Aşyrow", num: 9, pos: "Ýarym goragçy", grp: "AA-305", rating: 1195, faculty: "Maglumat ulgamlary fakulteti", birth_year: 2004, height_cm: 176, weight_kg: 71, seasons_played: "2023/2024 – 2025/2026", bio: "Oýun gurujy ýarym goragçy." },
      ];
      for (const p of samplePlayers) {
        db.prepare(
          `INSERT INTO team_players (id, team_id, sport, full_name, jersey_number, position, group_name, rating, status, seasons_played, faculty, birth_year, height_cm, weight_kg, bio)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)`,
        ).run(
          crypto.randomUUID(),
          p.teamId,
          p.sport,
          p.full_name,
          p.num,
          p.pos,
          p.grp,
          p.rating,
          p.seasons_played,
          p.faculty,
          p.birth_year,
          p.height_cm,
          p.weight_kg,
          p.bio,
        );
      }

      // Current Season (2025/2026) League & Bracket matches
      const vbLeague: Array<[number, number, number, number, string]> = [
        [0, 1, 3, 1, "2026-11-18"],
        [2, 3, 3, 2, "2026-11-19"],
        [4, 5, 1, 3, "2026-11-20"],
        [6, 7, 3, 0, "2026-11-21"],
        [0, 2, 3, 0, "2026-11-25"],
        [1, 3, 3, 1, "2026-11-26"],
      ];
      for (const [i1, i2, s1, s2, dt] of vbLeague) {
        db.prepare(
          `INSERT INTO matches (id, sport, season, round_number, team1_id, team2_id, match_date, match_time, venue, status, score1, score2, details, created_by)
           VALUES (?, 'voleybol', '2025/2026', 1, ?, ?, ?, '15:00', 'Esasy sport zaly', 'completed', ?, ?, '{"stage":"league"}', ?)`,
        ).run(crypto.randomUUID(), clubIds[i1], clubIds[i2], dt, s1, s2, adminId);
      }

      const qfPairs = [
        [0, 7, 3, 0, "completed"],
        [3, 4, 3, 1, "completed"],
        [1, 6, 3, 2, "completed"],
        [2, 5, null, null, "planned"],
      ] as const;

      qfPairs.forEach(([i1, i2, s1, s2, st], slot) => {
        const details = JSON.stringify({
          stage: "bracket",
          bracket_size: 8,
          bracket_round: "qf",
          bracket_slot: slot,
          seed1: i1 + 1,
          seed2: i2 + 1,
        });
        db.prepare(
          `INSERT INTO matches (id, sport, season, round_number, team1_id, team2_id, match_date, match_time, venue, status, score1, score2, details, created_by)
           VALUES (?, 'voleybol', '2025/2026', 1, ?, ?, '2026-12-08', ?, 'Esasy sport zaly', ?, ?, ?, ?, ?)`,
        ).run(crypto.randomUUID(), clubIds[i1], clubIds[i2], `${14 + slot}:00`, st, s1, s2, details, adminId);
      });

      db.prepare(
        `INSERT INTO matches (id, sport, season, round_number, team1_id, team2_id, match_date, match_time, venue, status, score1, score2, details, created_by)
         VALUES (?, 'voleybol', '2025/2026', 2, ?, ?, '2026-12-12', '16:00', 'Esasy sport zaly', 'planned', NULL, NULL, ?, ?)`,
      ).run(
        crypto.randomUUID(),
        clubIds[0],
        clubIds[3],
        JSON.stringify({ stage: "bracket", bracket_size: 8, bracket_round: "sf", bracket_slot: 0 }),
        adminId,
      );
      db.prepare(
        `INSERT INTO matches (id, sport, season, round_number, team1_id, team2_id, match_date, match_time, venue, status, score1, score2, details, created_by)
         VALUES (?, 'voleybol', '2025/2026', 2, ?, NULL, '2026-12-12', '17:30', 'Esasy sport zaly', 'planned', NULL, NULL, ?, ?)`,
      ).run(
        crypto.randomUUID(),
        clubIds[1],
        JSON.stringify({ stage: "bracket", bracket_size: 8, bracket_round: "sf", bracket_slot: 1 }),
        adminId,
      );
      db.prepare(
        `INSERT INTO matches (id, sport, season, round_number, team1_id, team2_id, match_date, match_time, venue, status, score1, score2, details, created_by)
         VALUES (?, 'voleybol', '2025/2026', 3, NULL, NULL, '2026-12-15', '18:00', 'Esasy sport zaly', 'planned', NULL, NULL, ?, ?)`,
      ).run(
        crypto.randomUUID(),
        JSON.stringify({ stage: "bracket", bracket_size: 8, bracket_round: "final", bracket_slot: 0 }),
        adminId,
      );

      // Mini-futbol matches (unified teams)
      const mfLeague: Array<[number, number, number, number, string]> = [
        [0, 3, 4, 2, "2026-11-22"],
        [1, 4, 2, 2, "2026-11-23"],
        [2, 5, 3, 1, "2026-11-24"],
        [0, 4, 5, 1, "2026-11-29"],
      ];
      for (const [i1, i2, s1, s2, dt] of mfLeague) {
        const scorers =
          i1 === 0
            ? [{ name: "Didar Durdyýew", team_id: clubIds[0], goals: 3 }]
            : [{ name: "Begenç Aşyrow", team_id: clubIds[i1], goals: 2 }];
        db.prepare(
          `INSERT INTO matches (id, sport, season, round_number, team1_id, team2_id, match_date, match_time, venue, status, score1, score2, details, created_by)
           VALUES (?, 'mini_futbol', '2025/2026', 1, ?, ?, ?, '16:30', 'Kiçi-futbol meýdançasy', 'completed', ?, ?, ?, ?)`,
        ).run(
          crypto.randomUUID(),
          clubIds[i1],
          clubIds[i2],
          dt,
          s1,
          s2,
          JSON.stringify({ stage: "league", scorers }),
          adminId,
        );
      }

      // Unified team matches for Shashka, Kusht, Stol Tennis (with board player names in details)
      db.prepare(
        `INSERT INTO matches (id, sport, season, round_number, team1_id, team2_id, match_date, match_time, venue, status, score1, score2, details, created_by)
         VALUES (?, 'shashka', '2025/2026', 1, ?, ?, '2026-12-02', '14:00', 'Stol tennisi otagy', 'completed', 1, 0, ?, ?)`,
      ).run(
        crypto.randomUUID(),
        clubIds[0],
        clubIds[1],
        JSON.stringify({ result: "p1", player1_name: "Aýna Öwezowa", player2_name: "Merjen Kakaýewa" }),
        adminId,
      );

      db.prepare(
        `INSERT INTO matches (id, sport, season, round_number, team1_id, team2_id, match_date, match_time, venue, status, score1, score2, details, created_by)
         VALUES (?, 'kusht', '2025/2026', 1, ?, ?, '2026-12-03', '15:00', 'Stol tennisi otagy', 'completed', 1, 0, ?, ?)`,
      ).run(
        crypto.randomUUID(),
        clubIds[0],
        clubIds[2],
        JSON.stringify({ result: "p1", player1_name: "Gurban Myradow", player2_name: "Kemal Öwezow" }),
        adminId,
      );

      db.prepare(
        `INSERT INTO matches (id, sport, season, round_number, team1_id, team2_id, match_date, match_time, venue, status, score1, score2, details, created_by)
         VALUES (?, 'stol_tennis', '2025/2026', 1, ?, ?, '2026-12-10', '16:00', 'Stol tennisi otagy', 'planned', NULL, NULL, ?, ?)`,
      ).run(
        crypto.randomUUID(),
        clubIds[0],
        clubIds[2],
        JSON.stringify({ player1_name: "Selim Hojageldiýew", player2_name: "Merdan Ataýew" }),
        adminId,
      );

      db.prepare("UPDATE app_settings SET institute_name = 'Sport Ulgamy', season = '2025/2026', sport_modes = ? WHERE singleton = 1").run(
        JSON.stringify({
          voleybol: { mode: "bracket", bracket_size: 8 },
          mini_futbol: { mode: "league", bracket_size: 8 },
        }),
      );
    });
    tx();
  } else {
    // Existing DB upgrade: ensure all teams participate across all sports and have SVG logos + Nesil club exists
    const existingTeams = db.prepare("SELECT id, name, logo_url, sports, rating FROM teams").all() as any[];
    for (const t of existingTeams) {
      const matchedClub = UNIFIED_CLUBS.find((c) => c.name.toLowerCase() === String(t.name).toLowerCase());
      const nextLogo = t.logo_url || matchedClub?.logo || "/logos/sanly.svg";
      const nextSports = !t.sports || t.sports === "[]" ? ALL_SPORTS_JSON : t.sports;
      const nextRating = t.rating && t.rating !== 1000 ? t.rating : matchedClub?.rating ?? 1050;
      db.prepare("UPDATE teams SET sport = 'all', sports = ?, logo_url = ?, rating = ? WHERE id = ?").run(
        nextSports,
        nextLogo,
        nextRating,
        t.id,
      );
    }

    if (!nesilId) {
      nesilId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO teams (id, name, sport, sports, description, rating, coach_id, created_by, logo_url, coach_name)
         VALUES (?, 'Nesil', 'all', ?, 'Institutyň köptaraply öňdebaryjy sport kluby', 1240, ?, ?, '/logos/nesil.svg', 'Myrat Berdiýew')`,
      ).run(nesilId, ALL_SPORTS_JSON, adminId, adminId);

      const nesilPlayers = [
        { sport: "shashka", full_name: "Aýna Öwezowa", num: 1, pos: "1-nji tagta", grp: "NS-201", rating: 1275 },
        { sport: "kusht", full_name: "Gurban Myradow", num: 2, pos: "Ussat", grp: "NS-401", rating: 1340 },
        { sport: "stol_tennis", full_name: "Selim Hojageldiýew", num: 4, pos: "Ýekelik", grp: "NS-205", rating: 1220 },
        { sport: "voleybol", full_name: "Maksat Geldiýew", num: 7, pos: "Hüjümçi", grp: "NS-301", rating: 1290 },
        { sport: "mini_futbol", full_name: "Didar Durdyýew", num: 10, pos: "Hüjümçi", grp: "NS-302", rating: 1310 },
      ];
      for (const p of nesilPlayers) {
        db.prepare(
          `INSERT INTO team_players (id, team_id, sport, full_name, jersey_number, position, group_name, rating)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(crypto.randomUUID(), nesilId, p.sport, p.full_name, p.num, p.pos, p.grp, p.rating);
      }
    }
  }

  // Ensure past season (2024/2025) completed matches exist so previous seasons can be explored
  const prevSeasonCount = (
    db.prepare("SELECT COUNT(*) AS n FROM matches WHERE season = '2024/2025'").get() as { n: number }
  ).n;
  if (prevSeasonCount === 0) {
    const allTeamRows = db.prepare("SELECT id, name FROM teams ORDER BY rating DESC LIMIT 4").all() as Array<{
      id: string;
      name: string;
    }>;
    if (allTeamRows.length >= 2) {
      const t0 = allTeamRows[0].id;
      const t1 = allTeamRows[1].id;
      const t2 = allTeamRows[2]?.id ?? t0;
      const t3 = allTeamRows[3]?.id ?? t1;

      db.prepare(
        `INSERT INTO matches (id, sport, season, round_number, team1_id, team2_id, match_date, match_time, venue, status, score1, score2, details, created_by)
         VALUES (?, 'voleybol', '2024/2025', 1, ?, ?, '2025-04-18', '16:00', 'Esasy sport zaly', 'completed', 3, 2, '{"stage":"bracket","bracket_size":4,"bracket_round":"final","bracket_slot":0}', ?)`,
      ).run(crypto.randomUUID(), t0, t1, adminId);

      db.prepare(
        `INSERT INTO matches (id, sport, season, round_number, team1_id, team2_id, match_date, match_time, venue, status, score1, score2, details, created_by)
         VALUES (?, 'mini_futbol', '2024/2025', 1, ?, ?, '2025-05-04', '17:00', 'Kiçi-futbol meýdançasy', 'completed', 4, 3, '{"stage":"league"}', ?)`,
      ).run(crypto.randomUUID(), t2, t3, adminId);

      db.prepare(
        `INSERT INTO matches (id, sport, season, round_number, team1_id, team2_id, match_date, match_time, venue, status, score1, score2, details, created_by)
         VALUES (?, 'kusht', '2024/2025', 1, ?, ?, '2025-03-14', '14:30', 'Stol tennisi otagy', 'completed', 1, 0, '{"result":"p1","player1_name":"Gurban Myradow","player2_name":"Kemal Öwezow"}', ?)`,
      ).run(crypto.randomUUID(), t0, t1, adminId);
    }
  }

  // Seed gallery items with match & player tags
  const mediaCount = (db.prepare("SELECT COUNT(*) AS n FROM media_assets").get() as { n: number }).n;
  if (mediaCount === 0) {
    const vbMatch = db
      .prepare("SELECT id FROM matches WHERE sport = 'voleybol' LIMIT 1")
      .get() as { id: string } | undefined;
    const mfMatch = db
      .prepare("SELECT id FROM matches WHERE sport = 'mini_futbol' LIMIT 1")
      .get() as { id: string } | undefined;
    const kushtMatch = db
      .prepare("SELECT id FROM matches WHERE sport = 'kusht' LIMIT 1")
      .get() as { id: string } | undefined;

    const galleryItems = [
      {
        name: "woleybol_final_pursat.jpg",
        title: "Woleýbol boýunça institut birinjiligi — Final pursaty",
        description: "Esasy sport zalynda Nesil we Sanly Tehnologiýa komandalarynyň arasyndaky duşuşyk.",
        sport: "voleybol",
        matchId: vbMatch?.id ?? null,
        tags: JSON.stringify([
          { name: "Maksat Geldiýew", team_name: "Nesil" },
          { name: "Süleýman Annabaýew", team_name: "Sanly Tehnologiýa" },
        ]),
        url: "/src/assets/images/gallery_volleyball_match_1796879855429.jpg",
      },
      {
        name: "kici_futbol_oyuny.jpg",
        title: "Kiçi-futbol meýdançasynda gyzgalaňly duşuşyk",
        description: "Nesil we Oguzhan FK komandalarynyň güýzki tapgyr oýny.",
        sport: "mini_futbol",
        matchId: mfMatch?.id ?? null,
        tags: JSON.stringify([
          { name: "Didar Durdyýew", team_name: "Nesil" },
          { name: "Eziz Meredow", team_name: "Oguzhan FK" },
        ]),
        url: "/src/assets/images/gallery_minifootball_pitch_1796879855924.jpg",
      },
      {
        name: "kusht_turniri_2026.jpg",
        title: "Küşt boýunça ýokary okuw mekdepler arasyndaky ýaryş",
        description: "Nesil we Energetika komandalarynyň arasyndaky klassyk küşt bäsleşigi.",
        sport: "kusht",
        matchId: kushtMatch?.id ?? null,
        tags: JSON.stringify([
          { name: "Gurban Myradow", team_name: "Nesil" },
          { name: "Kemal Öwezow", team_name: "Energetika" },
        ]),
        url: "/src/assets/images/gallery_chess_tournament_1796879856475.jpg",
      },
      {
        name: "stol_tennisi_yarysy.jpg",
        title: "Stol tennisi boýunça ýarym final oýunlary",
        description: "2-nji gatdaky ýörite sport otagynda geçirilen ýaryş.",
        sport: "stol_tennis",
        matchId: null,
        tags: JSON.stringify([{ name: "Selim Hojageldiýew", team_name: "Nesil" }]),
        url: "/src/assets/images/gallery_table_tennis_1796879856623.jpg",
      },
    ];

    for (const item of galleryItems) {
      db.prepare(
        `INSERT INTO media_assets (id, original_name, stored_name, mime_type, media_type, size_bytes, url, title, description, sport, match_id, tagged_players, uploaded_by)
         VALUES (?, ?, ?, 'image/jpeg', 'image', 245000, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        crypto.randomUUID(),
        item.name,
        `seed_${item.name}`,
        item.url,
        item.title,
        item.description,
        item.sport,
        item.matchId,
        item.tags,
        adminId,
      );
    }
  }

  // Seed initial announcements
  const annCount = (db.prepare("SELECT COUNT(*) AS n FROM announcements").get() as { n: number }).n;
  if (annCount === 0) {
    db.prepare(
      `INSERT INTO announcements (id, title, content, sport, match_date, venue, priority, pinned, created_by)
       VALUES (?, ?, ?, 'voleybol', '2026-12-12', 'Esasy sport zaly', 'important', 1, ?)`,
    ).run(
      crypto.randomUUID(),
      "Woleýbol boýunça ýarym final duşuşyklarynyň senesi tassyklandy",
      "Ähli ýarym finalçy komandalar oýun başlamazyndan 30 minut öň Esasy sport zalyna ýygnanmalydyr. Komanda formalaryny we talyp şahadatnamalaryny ýanyňyzda getirmegiňizi soraýarys.",
      adminId,
    );

    db.prepare(
      `INSERT INTO announcements (id, title, content, sport, match_date, venue, priority, pinned, created_by)
       VALUES (?, ?, ?, 'mini_futbol', '2026-12-14', 'Kiçi-futbol meýdançasy', 'normal', 0, ?)`,
    ).run(
      crypto.randomUUID(),
      "Kiçi-futbol ligasyndan 6 toparly pleý-off tapgyryna geçiş",
      "Aýlawly liga netijeleri jemlenenden soň, ilkinji 2 orny eýelän komanda göni ýarym finala geçýär, 3-6-njy orunlar bolsa saýlama tapgyrynda duşuşar.",
      adminId,
    );
  }

  // Seed initial player suggestions
  const sugCount = (db.prepare("SELECT COUNT(*) AS n FROM suggestions").get() as { n: number }).n;
  if (sugCount === 0 && playerId) {
    const anyTeam =
      nesilId ?? (db.prepare("SELECT id FROM teams LIMIT 1").get() as { id: string } | undefined)?.id ?? null;

    db.prepare(
      `INSERT INTO suggestions (id, user_id, team_id, sport, subject, message, status)
       VALUES (?, ?, ?, 'voleybol', ?, ?, 'pending')`,
    ).run(
      crypto.randomUUID(),
      playerId,
      anyTeam,
      "Türgenleşik wagtyny giçräk sagada süýşürmek barada teklip",
      "Salam hormatly administrator! Sapaklarymyz sagat 13:30-da gutarýandygy sebäpli, Woleýbol zalyndaky türgenleşik we taýýarlyk oýunlaryny 15:00-dan soň geçirmegi teklip edýäris.",
    );

    db.prepare(
      `INSERT INTO suggestions (id, user_id, team_id, sport, subject, message, status, admin_reply, replied_by, replied_at)
       VALUES (?, ?, ?, 'mini_futbol', ?, ?, 'answered', ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
    ).run(
      crypto.randomUUID(),
      playerId,
      anyTeam,
      "Komanda formalary üçin täze top we inventar",
      "Kiçi-futbol meýdançasynda taýýarlyk üçin goşmaça türgenleşik toplarynyň berilmegini haýyş edýäris.",
      "Teklibiňiz kabul edildi! Sport inventar otagyndan her komandanyň kapitany 2 sany täze top alyp biler.",
      adminId || null,
    );
  }

  // Ensure season_statuses marks 2024/2025 completed by default
  const settingsRow = db.prepare("SELECT id, season_statuses FROM app_settings WHERE singleton = 1").get() as
    | { id: string; season_statuses?: string }
    | undefined;
  if (settingsRow) {
    let statuses: Record<string, string> = {};
    try {
      statuses = settingsRow.season_statuses ? JSON.parse(settingsRow.season_statuses) : {};
    } catch {
      statuses = {};
    }
    if (!statuses["2024/2025"]) {
      statuses["2024/2025"] = "completed";
      statuses["2025/2026"] = statuses["2025/2026"] || "active";
      db.prepare("UPDATE app_settings SET season_statuses = ? WHERE id = ?").run(
        JSON.stringify(statuses),
        settingsRow.id,
      );
    }
  }

  // Seed season awards if empty
  const awardCount = (db.prepare("SELECT COUNT(*) AS n FROM season_awards").get() as { n: number }).n;
  if (awardCount === 0) {
    const nesil = db.prepare("SELECT id, name FROM teams WHERE lower(name) = 'nesil' LIMIT 1").get() as
      | { id: string; name: string }
      | undefined;
    const sanly = db.prepare("SELECT id, name FROM teams WHERE lower(name) LIKE 'sanly%' LIMIT 1").get() as
      | { id: string; name: string }
      | undefined;

    const awards = [
      {
        season: "2024/2025",
        sport: "voleybol",
        title: "Möwsümiň iň gowy oýunçysy (MVP)",
        player: "Maksat Geldiýew",
        teamId: nesil?.id ?? null,
        teamName: nesil?.name ?? "Nesil",
        notes: "Final oýnunda 18 oçko we blok boýunça öňdebaryjy",
      },
      {
        season: "2024/2025",
        sport: "mini_futbol",
        title: "Möwsümiň iň gowy bombardiri",
        player: "Didar Durdyýew",
        teamId: nesil?.id ?? null,
        teamName: nesil?.name ?? "Nesil",
        notes: "Möwsüm boýunça 11 gol",
      },
      {
        season: "2024/2025",
        sport: "kusht",
        title: "Möwsümiň iň gowy küştçüsi",
        player: "Gurban Myradow",
        teamId: nesil?.id ?? null,
        teamName: nesil?.name ?? "Nesil",
        notes: "Ýeňlişsiz çykyş",
      },
      {
        season: "2025/2026",
        sport: "voleybol",
        title: "Tapgyryň iň gowy oýunçysy",
        player: "Süleýman Annabaýew",
        teamId: sanly?.id ?? null,
        teamName: sanly?.name ?? "Sanly Tehnologiýa",
        notes: "Pas bermekde ýokary takyklyk",
      },
    ];

    for (const a of awards) {
      db.prepare(
        `INSERT INTO season_awards (id, season, sport, award_title, player_name, team_id, team_name, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(crypto.randomUUID(), a.season, a.sport, a.title, a.player, a.teamId, a.teamName, a.notes, adminId);
    }
  }

  // Seed former players archive if none exist yet
  const formerCount = (
    db.prepare("SELECT COUNT(*) AS n FROM team_players WHERE status = 'former'").get() as { n: number }
  ).n;
  if (formerCount === 0) {
    const nesilRow = db.prepare("SELECT id FROM teams WHERE lower(name) = 'nesil' LIMIT 1").get() as
      | { id: string }
      | undefined;
    const sanlyRow = db.prepare("SELECT id FROM teams WHERE lower(name) LIKE 'sanly%' LIMIT 1").get() as
      | { id: string }
      | undefined;
    const enerRow = db.prepare("SELECT id FROM teams WHERE lower(name) = 'energetika' LIMIT 1").get() as
      | { id: string }
      | undefined;

    const formerSamples = [
      nesilRow && {
        teamId: nesilRow.id,
        sport: "voleybol",
        full_name: "Baýramgeldi Orazow",
        num: 5,
        pos: "Kapitan / Hüjümçi",
        grp: "Uçurym-2025",
        rating: 1320,
        seasons_played: "2021/2022 – 2024/2025",
        left_season: "2024/2025",
        faculty: "Sanly tehnologiýalar fakulteti",
        birth_year: 2002,
        height_cm: 191,
        weight_kg: 83,
        bio: "2023 we 2024-nji ýyllaryň woleýbol çempiony, uçurym bolup topardan çykdy.",
      },
      sanlyRow && {
        teamId: sanlyRow.id,
        sport: "mini_futbol",
        full_name: "Guwançgeldi Ýazmyradow",
        num: 11,
        pos: "Goragçy",
        grp: "Uçurym-2025",
        rating: 1245,
        seasons_played: "2022/2023 – 2024/2025",
        left_season: "2024/2025",
        faculty: "Sanly tehnologiýalar fakulteti",
        birth_year: 2002,
        height_cm: 181,
        weight_kg: 76,
        bio: "3 möwsüm boýunça esasy goragçy hökmünde çykyş etdi.",
      },
      enerRow && {
        teamId: enerRow.id,
        sport: "kusht",
        full_name: "Şöhrat Hojamyradow",
        num: 1,
        pos: "1-nji tagta",
        grp: "Uçurym-2024",
        rating: 1280,
        seasons_played: "2020/2021 – 2023/2024",
        left_season: "2023/2024",
        faculty: "Energetika fakulteti",
        birth_year: 2001,
        height_cm: 175,
        weight_kg: 69,
        bio: "Institutyň küşt boýunça iki gezek baýrak eýesi.",
      },
    ].filter(Boolean) as Array<{
      teamId: string;
      sport: string;
      full_name: string;
      num: number;
      pos: string;
      grp: string;
      rating: number;
      seasons_played: string;
      left_season: string;
      faculty: string;
      birth_year: number;
      height_cm: number;
      weight_kg: number;
      bio: string;
    }>;

    for (const fp of formerSamples) {
      db.prepare(
        `INSERT INTO team_players (id, team_id, sport, full_name, jersey_number, position, group_name, rating, status, seasons_played, left_season, faculty, birth_year, height_cm, weight_kg, bio)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'former', ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        crypto.randomUUID(),
        fp.teamId,
        fp.sport,
        fp.full_name,
        fp.num,
        fp.pos,
        fp.grp,
        fp.rating,
        fp.seasons_played,
        fp.left_season,
        fp.faculty,
        fp.birth_year,
        fp.height_cm,
        fp.weight_kg,
        fp.bio,
      );
    }
  }
}
