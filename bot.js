/**
 * ╔══════════════════════════════════════════╗
 * ║     ROB RUN ARABIC — Discord Bot         ║
 * ║     /setup → builds everything           ║
 * ║     /commands → shows all commands       ║
 * ╚══════════════════════════════════════════╝
 *
 * SETUP:
 *   npm install discord.js @discordjs/rest discord-api-types dotenv
 *   Create .env with BOT_TOKEN and CLIENT_ID
 *   node bot.js
 */

require("dotenv").config();
const {
  Client,
  GatewayIntentBits,
  Partials,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  StringSelectMenuBuilder,
} = require("discord.js");
const { REST } = require("@discordjs/rest");
const { Routes } = require("discord-api-types/v10");

// ─── CONFIG ───────────────────────────────────────────────
const TOKEN     = process.env.BOT_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;

// In-memory store (replace with DB for production)
const store = {
  applications: new Map(),   // userId → { attempts, status, guildId }
  channelIds:   new Map(),   // name → channelId  (per guild)
  roleIds:      new Map(),   // name → roleId     (per guild)
  stats:        new Map(),   // guildId → { members, verified, clanMembers }
};

// ─── SLASH COMMANDS LIST ──────────────────────────────────
const commands = [
  {
    name: "setup",
    description: "🚀 يعمل كل قنوات ورتب السيرفر من الصفر (Admin فقط)",
    default_member_permissions: String(PermissionFlagsBits.Administrator),
  },
  {
    name: "commands",
    description: "📋 يعرض كل أوامر البوت",
  },
  {
    name: "verify",
    description: "✅ ابدأ عملية توثيق حسابك",
  },
  {
    name: "clan-apply",
    description: "🏰 قدم للانضمام للكلان",
  },
  {
    name: "accept",
    description: "✅ اقبل تقديم لاعب (Mod/Admin)",
    default_member_permissions: String(PermissionFlagsBits.ManageRoles),
    options: [
      {
        name: "user",
        description: "اللاعب اللي هتقبله",
        type: 6, // USER
        required: true,
      },
    ],
  },
  {
    name: "reject",
    description: "❌ ارفض تقديم لاعب (Mod/Admin)",
    default_member_permissions: String(PermissionFlagsBits.ManageRoles),
    options: [
      {
        name: "user",
        description: "اللاعب اللي هترفضه",
        type: 6,
        required: true,
      },
      {
        name: "reason",
        description: "سبب الرفض",
        type: 3, // STRING
        required: false,
      },
    ],
  },
  {
    name: "stats",
    description: "📊 يعرض إحصائيات السيرفر",
  },
  {
    name: "blacklist",
    description: "🚫 يحظر لاعب من التقديم نهائياً (Admin)",
    default_member_permissions: String(PermissionFlagsBits.Administrator),
    options: [
      {
        name: "user",
        description: "اللاعب",
        type: 6,
        required: true,
      },
    ],
  },
  {
    name: "event",
    description: "📅 أنشئ إيفنت جديد (Mod/Admin)",
    default_member_permissions: String(PermissionFlagsBits.ManageEvents),
    options: [
      {
        name: "title",
        description: "اسم الإيفنت",
        type: 3,
        required: true,
      },
      {
        name: "description",
        description: "وصف الإيفنت",
        type: 3,
        required: true,
      },
      {
        name: "date",
        description: "الموعد (مثال: الجمعة 10 PM)",
        type: 3,
        required: true,
      },
    ],
  },
  {
    name: "report",
    description: "🚨 ابلغ عن لاعب",
    options: [
      {
        name: "user",
        description: "اللاعب اللي هتبلغ عنه",
        type: 6,
        required: true,
      },
      {
        name: "reason",
        description: "سبب البلاغ",
        type: 3,
        required: true,
      },
    ],
  },
];

// ─── REGISTER COMMANDS ────────────────────────────────────
async function registerCommands(guildId) {
  const rest = new REST({ version: "10" }).setToken(TOKEN);
  await rest.put(Routes.applicationGuildCommands(CLIENT_ID, guildId), {
    body: commands,
  });
  console.log(`[✓] Commands registered for guild ${guildId}`);
}

// ─── CLIENT ───────────────────────────────────────────────
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel],
});

client.once("ready", async () => {
  console.log(`[✓] Bot online: ${client.user.tag}`);
  client.user.setActivity("Rob Run 🔫", { type: 0 });

  // سجل الأوامر لكل السيرفرات تلقائياً
  for (const guild of client.guilds.cache.values()) {
    await registerCommands(guild.id);
    console.log(`[✓] Commands registered: ${guild.name}`);
  }
});

client.on("guildCreate", async (guild) => {
  await registerCommands(guild.id);
});

// ─── SETUP FUNCTION ───────────────────────────────────────
async function runSetup(guild, interaction) {
  await interaction.editReply("⚙️ جاري إنشاء السيرفر... لحظة 🔧");

  const g = guild;
  const created = { roles: {}, channels: {} };

  // ── 1. ROLES ──────────────────────────────────────────
  const roleDefs = [
    { name: "👑 Admin",         color: 0xe74c3c, hoist: true,  pos: 10 },
    { name: "⚡ Mod",           color: 0xe67e22, hoist: true,  pos: 9  },
    { name: "👑 Clan Leader",   color: 0xf1c40f, hoist: true,  pos: 8  },
    { name: "🏰 Clan Member",   color: 0x9b59b6, hoist: true,  pos: 7  },
    { name: "🔫 Criminal",      color: 0xe74c3c, hoist: false, pos: 6  },
    { name: "👮 Cop",           color: 0x3498db, hoist: false, pos: 5  },
    { name: "✅ Verified",      color: 0x2ecc71, hoist: false, pos: 4  },
    { name: "👋 Member",        color: 0x95a5a6, hoist: false, pos: 3  },
    { name: "⭐ Active Player", color: 0xf39c12, hoist: false, pos: 2  },
    { name: "🚫 Blacklisted",   color: 0x2c3e50, hoist: false, pos: 1  },
  ];

  for (const r of roleDefs) {
    const role = await g.roles.create({
      name:        r.name,
      color:       r.color,
      hoist:       r.hoist,
      mentionable: true,
      reason:      "Rob Run Setup",
    });
    created.roles[r.name] = role;
    store.roleIds.set(`${g.id}:${r.name}`, role.id);
  }

  // Admin role permissions
  const adminRole  = created.roles["👑 Admin"];
  const modRole    = created.roles["⚡ Mod"];
  const clanMember = created.roles["🏰 Clan Member"];
  const verified   = created.roles["✅ Verified"];
  const member     = created.roles["👋 Member"];
  const blacklist  = created.roles["🚫 Blacklisted"];

  // ── 2. CATEGORIES & CHANNELS ──────────────────────────

  // Helper: create category
  async function makeCategory(name, overwrites) {
    return g.channels.create({
      name,
      type: ChannelType.GuildCategory,
      permissionOverwrites: overwrites || [],
    });
  }

  // Helper: create text channel
  async function makeText(name, parent, overwrites, topic) {
    const ch = await g.channels.create({
      name,
      type: ChannelType.GuildText,
      parent: parent.id,
      topic: topic || "",
      permissionOverwrites: overwrites || [],
      reason: "Rob Run Setup",
    });
    created.channels[name] = ch;
    store.channelIds.set(`${g.id}:${name}`, ch.id);
    return ch;
  }

  // Helper: create voice channel
  async function makeVoice(name, parent, overwrites) {
    return g.channels.create({
      name,
      type: ChannelType.GuildVoice,
      parent: parent.id,
      permissionOverwrites: overwrites || [],
      reason: "Rob Run Setup",
    });
  }

  // Everyone blocked from seeing admin stuff
  const everyoneDeny = [
    {
      id:   g.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel],
    },
  ];

  const adminOnly = [
    ...everyoneDeny,
    { id: adminRole.id,  allow: [PermissionFlagsBits.ViewChannel] },
  ];

  const modAndAdmin = [
    ...everyoneDeny,
    { id: adminRole.id, allow: [PermissionFlagsBits.ViewChannel] },
    { id: modRole.id,   allow: [PermissionFlagsBits.ViewChannel] },
  ];

  const readOnly = [
    {
      id:   g.roles.everyone.id,
      allow: [PermissionFlagsBits.ViewChannel],
      deny:  [PermissionFlagsBits.SendMessages],
    },
  ];

  const clanOnly = [
    ...everyoneDeny,
    { id: clanMember.id,                        allow: [PermissionFlagsBits.ViewChannel] },
    { id: created.roles["👑 Clan Leader"].id,   allow: [PermissionFlagsBits.ViewChannel] },
    { id: adminRole.id,                         allow: [PermissionFlagsBits.ViewChannel] },
    { id: modRole.id,                           allow: [PermissionFlagsBits.ViewChannel] },
  ];

  // ── CAT 1: المعلومات
  const catInfo = await makeCategory("📌 المعلومات");
  const chRules   = await makeText("rules",        catInfo, readOnly, "قوانين السيرفر");
  const chAnn     = await makeText("announcements", catInfo, readOnly, "إعلانات السيرفر");
  const chNews    = await makeText("server-news",   catInfo, readOnly, "أخبار Rob Run");
  const chRolesI  = await makeText("roles-info",    catInfo, readOnly, "شرح الرتب");

  // ── CAT 2: اللعبة
  const catGame = await makeCategory("🎮 اللعبة");
  await makeText("general-chat",     catGame, [], "دردشة عامة");
  await makeText("rob-run-tips",     catGame, [], "نصايح وتيبس");
  await makeText("weekly-wipe",      catGame, [], "تنبيهات الـ Wipe الأسبوعي");
  await makeText("market",           catGame, [], "بيع وشراء");
  await makeText("looking-for-group",catGame, [], "دوّر على فريق");

  // ── CAT 3: الكلان (عام)
  const catClan = await makeCategory("🏰 الكلان");
  const chClanRules = await makeText("clan-rules",  catClan, readOnly, "قوانين الكلان");
  const chClanApply = await makeText("clan-apply",  catClan, [], "قدم للانضمام للكلان");
  const chClanList  = await makeText("clan-list",   catClan, readOnly, "الكلانات المعتمدة");

  // ── CAT 4: الكلان (أعضاء فقط)
  const catClanPriv = await makeCategory("🔒 الكلان — أعضاء", clanOnly);
  await makeText("clan-announcements", catClanPriv, clanOnly, "إعلانات الكلان");
  await makeText("clan-chat",          catClanPriv, clanOnly, "دردشة الكلان");

  // ── CAT 5: التوثيق
  const catVerify = await makeCategory("✅ التوثيق");
  const chVerify  = await makeText("verify-here",    catVerify, [], "وثّق نفسك هنا");
  await makeText("verify-pending",   catVerify, modAndAdmin, "طلبات التوثيق");
  await makeText("verified-log",     catVerify, adminOnly,   "سجل التوثيق");

  // ── CAT 6: الميديا
  const catMedia = await makeCategory("📸 الميديا");
  await makeText("clips",       catMedia, [], "كليبات وموومنتس");
  await makeText("screenshots", catMedia, [], "لقطات شاشة");
  await makeText("memes",       catMedia, [], "ميمز");
  await makeText("fan-art",     catMedia, [], "فان آرت");

  // ── CAT 7: الإدارة
  const catAdmin = await makeCategory("🔱 الإدارة", adminOnly);
  await makeText("clan-pending",  catAdmin, modAndAdmin, "تقديمات الكلان");
  await makeText("clan-logs",     catAdmin, adminOnly,   "سجل القبول والرفض");
  await makeText("report-log",    catAdmin, modAndAdmin, "البلاغات");
  await makeText("server-stats",  catAdmin, modAndAdmin, "إحصائيات السيرفر");
  await makeText("admin-chat",    catAdmin, adminOnly,   "دردشة الإدارة");

  // ── CAT 8: الصوت
  const catVoice = await makeCategory("🎙️ الصوت");
  await makeVoice("🔊 General VC", catVoice);
  await makeVoice("🔊 Squad 1",    catVoice);
  await makeVoice("🔊 Squad 2",    catVoice);
  await makeVoice("🔊 AFK",        catVoice);

  // ── CAT 9: الإيفنتس
  const catEvents = await makeCategory("📅 الإيفنتس");
  await makeText("events",       catEvents, readOnly, "الإيفنتس القادمة");
  await makeText("partnerships", catEvents, readOnly, "شراكات");

  // ── 3. EMBED MESSAGES ─────────────────────────────────

  // Rules embed
  await chRules.send({
    embeds: [new EmbedBuilder()
      .setTitle("📋 قوانين السيرفر")
      .setColor(0xe74c3c)
      .setDescription([
        "**1.** احترم الجميع",
        "**2.** ممنوع السب والإهانة",
        "**3.** ممنوع السبام",
        "**4.** ممنوع الإعلانات بدون إذن",
        "**5.** اتكلم في القنوات المخصصة",
        "**6.** الإدارة كلمتها الأخيرة",
      ].join("\n"))
      .setFooter({ text: "Rob Run Arabic — مجتمع اللعبة" })
    ],
  });

  // Roles info embed
  await chRolesI.send({
    embeds: [new EmbedBuilder()
      .setTitle("🎖️ شرح الرتب")
      .setColor(0xf1c40f)
      .addFields(
        { name: "👋 Member",        value: "كل الأعضاء الجدد",          inline: true },
        { name: "✅ Verified",      value: "وثّق حسابه في Rob Run",      inline: true },
        { name: "🔫 Criminal",      value: "يلعب دور Criminal",          inline: true },
        { name: "👮 Cop",           value: "يلعب دور Cop",               inline: true },
        { name: "⭐ Active Player", value: "لاعب نشيط في السيرفر",       inline: true },
        { name: "🏰 Clan Member",   value: "عضو في كلان معتمد",          inline: true },
        { name: "👑 Clan Leader",   value: "قائد كلان معتمد",            inline: true },
        { name: "⚡ Mod",           value: "مشرف السيرفر",               inline: true },
        { name: "👑 Admin",         value: "إدارة السيرفر",              inline: true },
        { name: "🚫 Blacklisted",   value: "محظور من التقديم نهائياً",   inline: true },
      )
      .setFooter({ text: "استخدم /verify و /clan-apply للحصول على رتبتك" })
    ],
  });

  // Clan apply embed
  await chClanApply.send({
    embeds: [new EmbedBuilder()
      .setTitle("🏰 انضم للكلان")
      .setColor(0x9b59b6)
      .setDescription([
        "عايز تنضم للكلان؟ استخدم الأمر `/clan-apply`",
        "",
        "**الشروط:**",
        "• حساب موثق ✅",
        "• عندك وقت كافي للعب",
        "• محترم مع الأعضاء",
        "",
        "**عندك 3 محاولات بس** — خليها تعدّي",
      ].join("\n"))
      .setFooter({ text: "الرفض مش نهاية العالم — طور نفسك وارجع" })
    ],
  });

  // Verify embed
  await chVerify.send({
    embeds: [new EmbedBuilder()
      .setTitle("🔐 توثيق الحساب")
      .setColor(0x2ecc71)
      .setDescription([
        "وثّق نفسك عشان توصل لكل مميزات السيرفر",
        "",
        "**استخدم:** `/verify`",
        "",
        "**اللي محتاجه:**",
        "• اسمك في Rob Run",
        "• screenshot لبروفايلك في اللعبة",
        "• ساعات اللعب من Steam",
        "• بلدك",
      ].join("\n"))
    ],
  });

  // Server stats initial
  const statsChannel = created.channels["server-stats"];
  if (statsChannel) {
    await statsChannel.send({
      embeds: [buildStatsEmbed(g)],
    });
  }

  // ── 4. ASSIGN ADMIN ROLE TO SETUP USER ────────────────
  try {
    const setupMember = await g.members.fetch(interaction.user.id);
    await setupMember.roles.add(adminRole);
  } catch (_) {}

  await interaction.editReply({
    embeds: [new EmbedBuilder()
      .setTitle("✅ السيرفر اتعمل بنجاح!")
      .setColor(0x2ecc71)
      .setDescription([
        "كل القنوات والرتب اتعملت 🎉",
        "",
        "**الأوامر المتاحة:**",
        "• `/commands` — كل الأوامر",
        "• `/verify` — توثيق اللاعبين",
        "• `/clan-apply` — تقديم للكلان",
        "• `/accept @user` — قبول تقديم",
        "• `/reject @user` — رفض تقديم",
        "• `/stats` — إحصائيات السيرفر",
        "• `/event` — إنشاء إيفنت",
        "• `/report @user` — بلاغ",
        "• `/blacklist @user` — حظر من التقديم",
      ].join("\n"))
      .setFooter({ text: "Rob Run Arabic 🔫" })
    ],
  });
}

// ─── STATS EMBED BUILDER ─────────────────────────────────
function buildStatsEmbed(guild) {
  const members      = guild.memberCount || 0;
  const verifiedRole = guild.roles.cache.find(r => r.name === "✅ Verified");
  const clanRole     = guild.roles.cache.find(r => r.name === "🏰 Clan Member");
  const verified     = verifiedRole?.members.size || 0;
  const clanMembers  = clanRole?.members.size || 0;

  return new EmbedBuilder()
    .setTitle("📊 إحصائيات السيرفر")
    .setColor(0x3498db)
    .addFields(
      { name: "👥 الأعضاء",        value: String(members),     inline: true },
      { name: "✅ الموثقين",        value: String(verified),    inline: true },
      { name: "🏰 أعضاء الكلان",   value: String(clanMembers), inline: true },
    )
    .setTimestamp()
    .setFooter({ text: "يتحدث تلقائياً" });
}

// ─── INTERACTION HANDLER ─────────────────────────────────
client.on("interactionCreate", async (interaction) => {
  // ── SLASH COMMANDS ──────────────────────────────────
  if (interaction.isChatInputCommand()) {
    const { commandName, guild, member, user } = interaction;

    // /setup
    if (commandName === "setup") {
      if (!member.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({ content: "❌ Admins فقط", ephemeral: true });
      }
      await interaction.deferReply({ ephemeral: true });
      await registerCommands(guild.id);
      await runSetup(guild, interaction);
    }

    // /commands
    else if (commandName === "commands") {
      await interaction.reply({
        ephemeral: true,
        embeds: [new EmbedBuilder()
          .setTitle("📋 أوامر البوت — Rob Run Arabic")
          .setColor(0x9b59b6)
          .addFields(
            {
              name: "🚀 الأساسية",
              value: [
                "`/setup` — يعمل السيرفر كامل من الصفر",
                "`/commands` — يعرض الأوامر دي",
              ].join("\n"),
            },
            {
              name: "✅ التوثيق",
              value: [
                "`/verify` — وثّق حسابك في Rob Run",
              ].join("\n"),
            },
            {
              name: "🏰 الكلان",
              value: [
                "`/clan-apply` — قدم للانضمام للكلان",
                "`/accept @user` — اقبل لاعب (Mod+)",
                "`/reject @user [reason]` — ارفض لاعب (Mod+)",
                "`/blacklist @user` — احظر من التقديم (Admin)",
              ].join("\n"),
            },
            {
              name: "📊 السيرفر",
              value: [
                "`/stats` — إحصائيات السيرفر",
                "`/event <title> <desc> <date>` — إنشاء إيفنت (Mod+)",
                "`/report @user <reason>` — بلاغ على لاعب",
              ].join("\n"),
            },
          )
          .setFooter({ text: "Rob Run Arabic 🔫 | 6767" })
        ],
      });
    }

    // /verify
    else if (commandName === "verify") {
      const modal = new ModalBuilder()
        .setCustomId("verify_modal")
        .setTitle("🔐 توثيق الحساب");

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("ign")
            .setLabel("اسمك في Rob Run")
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("hours")
            .setLabel("ساعات اللعب في Steam")
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("country")
            .setLabel("بلدك")
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("screenshot")
            .setLabel("لينك screenshot البروفايل")
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
        ),
      );

      await interaction.showModal(modal);
    }

    // /clan-apply
    else if (commandName === "clan-apply") {
      const userId = user.id;
      const appData = store.applications.get(userId) || { attempts: 0, status: "none" };

      if (appData.status === "blacklisted") {
        return interaction.reply({
          content: "🚫 أنت محظور من التقديم.",
          ephemeral: true,
        });
      }
      if (appData.status === "accepted") {
        return interaction.reply({
          content: "✅ أنت بالفعل عضو في الكلان!",
          ephemeral: true,
        });
      }
      if (appData.attempts >= 3) {
        return interaction.reply({
          content: "❌ استنفدت محاولاتك الثلاث. تواصل مع الإدارة لو عندك سبب.",
          ephemeral: true,
        });
      }

      const modal = new ModalBuilder()
        .setCustomId("clan_apply_modal")
        .setTitle("🏰 تقديم للكلان");

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("ign")
            .setLabel("اسمك في Rob Run")
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("hours")
            .setLabel("ساعات اللعب")
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("role_pref")
            .setLabel("الدور المفضل (Criminal / Cop / Both)")
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("play_time")
            .setLabel("وقت لعبك اليومي")
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("why")
            .setLabel("ليش تبي تنضم؟")
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
        ),
      );

      await interaction.showModal(modal);
    }

    // /accept
    else if (commandName === "accept") {
      const target = interaction.options.getUser("user");
      const guildMember = await guild.members.fetch(target.id).catch(() => null);
      if (!guildMember) return interaction.reply({ content: "❌ ما لقيت العضو.", ephemeral: true });

      const clanRole = guild.roles.cache.find(r => r.name === "🏰 Clan Member");
      if (clanRole) await guildMember.roles.add(clanRole);

      store.applications.set(target.id, {
        ...(store.applications.get(target.id) || {}),
        status: "accepted",
      });

      // DM the accepted user
      try {
        await target.send({
          embeds: [new EmbedBuilder()
            .setTitle("🏰 تم قبولك في الكلان!")
            .setColor(0x2ecc71)
            .setDescription([
              `أهلاً **${target.username}** 🎉`,
              "",
              "تم قبول طلبك بنجاح.",
              "دلوقتي عندك وصول لـ clan-chat و clan-announcements.",
              "",
              "يلا نشتغل 🔫",
            ].join("\n"))
          ],
        });
      } catch (_) {}

      // Log it
      const logCh = guild.channels.cache.find(c => c.name === "clan-logs");
      if (logCh) {
        await logCh.send({
          embeds: [new EmbedBuilder()
            .setTitle("✅ قبول عضو")
            .setColor(0x2ecc71)
            .addFields(
              { name: "العضو",   value: `${target.tag} (${target.id})`, inline: true },
              { name: "بواسطة", value: `${user.tag}`,                   inline: true },
            )
            .setTimestamp()
          ],
        });
      }

      await interaction.reply({ content: `✅ تم قبول **${target.username}** في الكلان.`, ephemeral: true });
    }

    // /reject
    else if (commandName === "reject") {
      const target = interaction.options.getUser("user");
      const reason = interaction.options.getString("reason") || "لم يتم تحديد سبب";
      const appData = store.applications.get(target.id) || { attempts: 0 };
      const newAttempts = (appData.attempts || 0) + 1;
      const remaining = 3 - newAttempts;

      store.applications.set(target.id, {
        ...appData,
        attempts: newAttempts,
        status: remaining <= 0 ? "maxed" : "rejected",
      });

      // DM the rejected user
      try {
        await target.send({
          embeds: [new EmbedBuilder()
            .setTitle("❌ تم رفض طلبك")
            .setColor(0xe74c3c)
            .setDescription([
              `**السبب:** ${reason}`,
              "",
              remaining > 0
                ? `عندك **${remaining}** محاولة/محاولات باقية.\nحاول بعد 3 أيام وطور نفسك 💪`
                : "⚠️ استنفدت محاولاتك الثلاث. تواصل مع الإدارة.",
            ].join("\n"))
          ],
        });
      } catch (_) {}

      // Log it
      const logCh = guild.channels.cache.find(c => c.name === "clan-logs");
      if (logCh) {
        await logCh.send({
          embeds: [new EmbedBuilder()
            .setTitle("❌ رفض عضو")
            .setColor(0xe74c3c)
            .addFields(
              { name: "العضو",         value: `${target.tag} (${target.id})`, inline: true },
              { name: "بواسطة",        value: `${user.tag}`,                  inline: true },
              { name: "السبب",         value: reason,                         inline: false },
              { name: "المحاولات",     value: `${newAttempts}/3`,             inline: true },
              { name: "باقي",          value: `${Math.max(0, remaining)}`,    inline: true },
            )
            .setTimestamp()
          ],
        });
      }

      await interaction.reply({ content: `❌ تم رفض **${target.username}**. محاولات: ${newAttempts}/3`, ephemeral: true });
    }

    // /stats
    else if (commandName === "stats") {
      await interaction.reply({
        embeds: [buildStatsEmbed(guild)],
      });
    }

    // /blacklist
    else if (commandName === "blacklist") {
      const target = interaction.options.getUser("user");
      store.applications.set(target.id, {
        ...(store.applications.get(target.id) || {}),
        status: "blacklisted",
      });

      const blRole = guild.roles.cache.find(r => r.name === "🚫 Blacklisted");
      const guildMember = await guild.members.fetch(target.id).catch(() => null);
      if (guildMember && blRole) await guildMember.roles.add(blRole);

      try {
        await target.send({
          embeds: [new EmbedBuilder()
            .setTitle("🚫 تم حظرك من التقديم")
            .setColor(0x2c3e50)
            .setDescription("تم حظرك من تقديم طلبات الكلان نهائياً.\nتواصل مع الإدارة لو مش فاهم ليه.")
          ],
        });
      } catch (_) {}

      await interaction.reply({ content: `🚫 تم حظر **${target.username}** من التقديم.`, ephemeral: true });
    }

    // /event
    else if (commandName === "event") {
      const title = interaction.options.getString("title");
      const desc  = interaction.options.getString("description");
      const date  = interaction.options.getString("date");

      const eventsCh = guild.channels.cache.find(c => c.name === "events");
      if (!eventsCh) return interaction.reply({ content: "❌ ما لقيت قناة events.", ephemeral: true });

      await eventsCh.send({
        embeds: [new EmbedBuilder()
          .setTitle(`📅 ${title}`)
          .setColor(0xf39c12)
          .setDescription(desc)
          .addFields(
            { name: "⏰ الموعد", value: date, inline: true },
            { name: "🎯 منظم بواسطة", value: user.tag, inline: true },
          )
          .setTimestamp()
        ],
      });

      await interaction.reply({ content: `✅ الإيفنت اتنشر في events.`, ephemeral: true });
    }

    // /report
    else if (commandName === "report") {
      const target = interaction.options.getUser("user");
      const reason = interaction.options.getString("reason");

      const reportCh = guild.channels.cache.find(c => c.name === "report-log");
      if (reportCh) {
        await reportCh.send({
          embeds: [new EmbedBuilder()
            .setTitle("🚨 بلاغ جديد")
            .setColor(0xe74c3c)
            .addFields(
              { name: "المُبلَّغ عنه", value: `${target.tag} (${target.id})`, inline: true },
              { name: "المُبلِّغ",     value: `${user.tag} (${user.id})`,     inline: true },
              { name: "السبب",         value: reason,                         inline: false },
            )
            .setTimestamp()
          ],
        });
      }

      await interaction.reply({ content: "✅ وصل البلاغ للإدارة. شكراً.", ephemeral: true });
    }
  }

  // ── MODAL SUBMITS ────────────────────────────────────
  if (interaction.isModalSubmit()) {
    const { guild, user } = interaction;

    // Verify modal
    if (interaction.customId === "verify_modal") {
      const ign        = interaction.fields.getTextInputValue("ign");
      const hours      = interaction.fields.getTextInputValue("hours");
      const country    = interaction.fields.getTextInputValue("country");
      const screenshot = interaction.fields.getTextInputValue("screenshot");

      const pendingCh = guild.channels.cache.find(c => c.name === "verify-pending");
      if (pendingCh) {
        await pendingCh.send({
          embeds: [new EmbedBuilder()
            .setTitle("🔐 طلب توثيق جديد")
            .setColor(0x2ecc71)
            .addFields(
              { name: "Discord",      value: `${user.tag} (${user.id})`, inline: true },
              { name: "IGN",          value: ign,                        inline: true },
              { name: "ساعات اللعب", value: hours,                      inline: true },
              { name: "البلد",        value: country,                    inline: true },
              { name: "Screenshot",   value: screenshot,                  inline: false },
            )
            .setTimestamp()
          ],
          components: [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId(`verify_accept:${user.id}`)
                .setLabel("قبول ✅")
                .setStyle(ButtonStyle.Success),
              new ButtonBuilder()
                .setCustomId(`verify_reject:${user.id}`)
                .setLabel("رفض ❌")
                .setStyle(ButtonStyle.Danger),
            ),
          ],
        });
      }

      await interaction.reply({
        content: "✅ وصل طلبك! الإدارة هتراجعه قريباً.",
        ephemeral: true,
      });
    }

    // Clan apply modal
    if (interaction.customId === "clan_apply_modal") {
      const ign       = interaction.fields.getTextInputValue("ign");
      const hours     = interaction.fields.getTextInputValue("hours");
      const rolePref  = interaction.fields.getTextInputValue("role_pref");
      const playTime  = interaction.fields.getTextInputValue("play_time");
      const why       = interaction.fields.getTextInputValue("why");

      const appData = store.applications.get(user.id) || { attempts: 0 };
      store.applications.set(user.id, {
        ...appData,
        attempts:   (appData.attempts || 0) + 1,
        status:     "pending",
        lastApply:  Date.now(),
      });

      const pendingCh = guild.channels.cache.find(c => c.name === "clan-pending");
      if (pendingCh) {
        const attemptNum = store.applications.get(user.id).attempts;
        await pendingCh.send({
          embeds: [new EmbedBuilder()
            .setTitle(`🏰 تقديم كلان جديد — محاولة ${attemptNum}/3`)
            .setColor(0x9b59b6)
            .addFields(
              { name: "Discord",          value: `${user.tag} (${user.id})`, inline: true },
              { name: "IGN",              value: ign,                        inline: true },
              { name: "ساعات اللعب",     value: hours,                      inline: true },
              { name: "الدور المفضل",    value: rolePref,                   inline: true },
              { name: "وقت اللعب اليومي",value: playTime,                   inline: true },
              { name: "سبب الانضمام",    value: why,                        inline: false },
            )
            .setTimestamp()
          ],
          components: [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId(`clan_accept:${user.id}`)
                .setLabel("قبول ✅")
                .setStyle(ButtonStyle.Success),
              new ButtonBuilder()
                .setCustomId(`clan_reject:${user.id}`)
                .setLabel("رفض ❌")
                .setStyle(ButtonStyle.Danger),
            ),
          ],
        });
      }

      await interaction.reply({
        content: `✅ وصل طلبك! عندك **${3 - store.applications.get(user.id).attempts}** محاولات باقية بعد دي.`,
        ephemeral: true,
      });
    }
  }

  // ── BUTTON INTERACTIONS ──────────────────────────────
  if (interaction.isButton()) {
    const { guild, user, customId } = interaction;
    const [action, targetId] = customId.split(":");

    // Verify accept button
    if (action === "verify_accept") {
      const target      = await client.users.fetch(targetId).catch(() => null);
      const guildMember = target ? await guild.members.fetch(targetId).catch(() => null) : null;

      const verRole = guild.roles.cache.find(r => r.name === "✅ Verified");
      if (guildMember && verRole) await guildMember.roles.add(verRole);

      const logCh = guild.channels.cache.find(c => c.name === "verified-log");
      if (logCh && target) {
        await logCh.send({
          embeds: [new EmbedBuilder()
            .setTitle("✅ توثيق مقبول")
            .setColor(0x2ecc71)
            .addFields(
              { name: "العضو",   value: `${target.tag} (${targetId})`, inline: true },
              { name: "بواسطة", value: `${user.tag}`,                  inline: true },
            )
            .setTimestamp()
          ],
        });
      }

      if (target) {
        try {
          await target.send({
            embeds: [new EmbedBuilder()
              .setTitle("✅ تم توثيق حسابك!")
              .setColor(0x2ecc71)
              .setDescription("أهلاً! حسابك اتوثق بنجاح في سيرفر Rob Run Arabic 🎉")
            ],
          });
        } catch (_) {}
      }

      await interaction.update({ components: [] });
      await interaction.followUp({ content: `✅ تم توثيق **${target?.username || targetId}**`, ephemeral: true });
    }

    // Verify reject button
    if (action === "verify_reject") {
      const target = await client.users.fetch(targetId).catch(() => null);
      if (target) {
        try {
          await target.send({
            embeds: [new EmbedBuilder()
              .setTitle("❌ تم رفض طلب التوثيق")
              .setColor(0xe74c3c)
              .setDescription("تم رفض طلب التوثيق. تواصل مع الإدارة للمزيد.")
            ],
          });
        } catch (_) {}
      }
      await interaction.update({ components: [] });
      await interaction.followUp({ content: `❌ تم رفض توثيق **${target?.username || targetId}**`, ephemeral: true });
    }

    // Clan accept button
    if (action === "clan_accept") {
      const target      = await client.users.fetch(targetId).catch(() => null);
      const guildMember = target ? await guild.members.fetch(targetId).catch(() => null) : null;

      const clanRole = guild.roles.cache.find(r => r.name === "🏰 Clan Member");
      if (guildMember && clanRole) await guildMember.roles.add(clanRole);

      store.applications.set(targetId, {
        ...(store.applications.get(targetId) || {}),
        status: "accepted",
      });

      if (target) {
        try {
          await target.send({
            embeds: [new EmbedBuilder()
              .setTitle("🏰 تم قبولك في الكلان!")
              .setColor(0x2ecc71)
              .setDescription([
                `أهلاً **${target.username}** 🎉`,
                "تم قبول طلبك بنجاح.",
                "دلوقتي عندك وصول لـ clan-chat و clan-announcements.",
                "يلا نشتغل 🔫",
              ].join("\n"))
            ],
          });
        } catch (_) {}
      }

      const logCh = guild.channels.cache.find(c => c.name === "clan-logs");
      if (logCh && target) {
        await logCh.send({
          embeds: [new EmbedBuilder()
            .setTitle("✅ قبول عضو جديد")
            .setColor(0x2ecc71)
            .addFields(
              { name: "العضو",   value: `${target.tag} (${targetId})`, inline: true },
              { name: "بواسطة", value: `${user.tag}`,                  inline: true },
            )
            .setTimestamp()
          ],
        });
      }

      await interaction.update({ components: [] });
      await interaction.followUp({ content: `✅ تم قبول **${target?.username || targetId}** في الكلان.`, ephemeral: true });
    }

    // Clan reject button
    if (action === "clan_reject") {
      const target  = await client.users.fetch(targetId).catch(() => null);
      const appData = store.applications.get(targetId) || { attempts: 0 };
      const remaining = 3 - (appData.attempts || 0);

      store.applications.set(targetId, {
        ...appData,
        status: remaining <= 0 ? "maxed" : "rejected",
      });

      if (target) {
        try {
          await target.send({
            embeds: [new EmbedBuilder()
              .setTitle("❌ تم رفض طلب الكلان")
              .setColor(0xe74c3c)
              .setDescription(
                remaining > 0
                  ? `عندك **${remaining}** محاولة/محاولات باقية. حاول تطور نفسك وارجع 💪`
                  : "⚠️ استنفدت محاولاتك الثلاث. تواصل مع الإدارة."
              )
            ],
          });
        } catch (_) {}
      }

      const logCh = guild.channels.cache.find(c => c.name === "clan-logs");
      if (logCh && target) {
        await logCh.send({
          embeds: [new EmbedBuilder()
            .setTitle("❌ رفض تقديم")
            .setColor(0xe74c3c)
            .addFields(
              { name: "العضو",     value: `${target.tag} (${targetId})`,       inline: true },
              { name: "بواسطة",   value: `${user.tag}`,                        inline: true },
              { name: "باقي",     value: `${Math.max(0, remaining)} محاولات`, inline: true },
            )
            .setTimestamp()
          ],
        });
      }

      await interaction.update({ components: [] });
      await interaction.followUp({ content: `❌ تم رفض **${target?.username || targetId}**.`, ephemeral: true });
    }
  }
});

// ─── LAUNCH ───────────────────────────────────────────────
client.login(TOKEN);
