import type { Account, DiscoverItem, DiscoverTab, Friend, NewsItem, PartnerServer, Profile, SavedSkin, SkinGroup } from "./types";

export const MOCK_PROFILES: Profile[] = [
  { id: "p1", name: "1.21.11-Fabric", version: "1.21.11", loader: "Fabric", java: "Java 21+", memory: "3.0GB", active: true, performancePack: true, lastPlayed: "2 hours ago" },
  { id: "p2", name: "Survival Plus", version: "1.21.4", loader: "Fabric", java: "Java 21+", memory: "4.0GB", active: false, performancePack: true, lastPlayed: "Yesterday" },
  { id: "p3", name: "Cobblemon Adventure", version: "1.20.1", loader: "Forge", java: "Java 17+", memory: "6.0GB", active: false, performancePack: false, lastPlayed: "3 days ago" },
  { id: "p4", name: "Vanilla Latest", version: "1.21.11", loader: "Vanilla", java: "Java 21+", memory: "2.0GB", active: false, performancePack: false, lastPlayed: "Last week" },
  { id: "p5", name: "Create Modded", version: "1.20.1", loader: "Forge", java: "Java 17+", memory: "8.0GB", active: false, performancePack: true, lastPlayed: "2 weeks ago" },
];

export const MOCK_SERVERS: PartnerServer[] = [
  { id: "s1", name: "Hypixel", address: "mc.hypixel.net", players: 35000, maxPlayers: 100000, online: true, category: "Minigames", featured: true, accent: "#f5b524", motd: "The largest Minecraft server network. Bed Wars, SkyBlock, SkyWars and more.", description: "Hypixel is the largest Minecraft server in the world, home to SkyBlock, Bed Wars and dozens of live minigames with competitive leaderboards and seasonal events." },
  { id: "s2", name: "Mineplex", address: "mineplex.com", players: 400, maxPlayers: 20000, online: true, category: "Minigames", accent: "#f59e0b", motd: "Classic minigames, reimagined for a new era.", description: "One of the original Minecraft server networks, rebuilt with modern anti-cheat, party systems and community-run game nights every weekend." },
  { id: "s3", name: "MCC Island", address: "mcisland.net", players: 650, maxPlayers: 12000, online: true, category: "Minigames", accent: "#22c55e", motd: "Official Noxcrew games — Parkour Warrior, Battle Box, Sky Battle.", description: "The official server from the Noxcrew team behind the Minecraft Championship. Compete in Battle Box, Hole in the Wall and TGTTOS with ranked seasons." },
  { id: "s4", name: "DonutSMP", address: "donutsmp.net", players: 32000, maxPlayers: 40000, online: true, category: "SMP", accent: "#38bdf8", motd: "Hardcore-style economy SMP. Grind, trade, dominate.", description: "A hardcore economy survival server where every death matters. Auction house, custom enchantments, dungeons and a player-driven market." },
  { id: "s5", name: "Hoplite", address: "hoplite.gg", players: 2100, maxPlayers: 5000, online: true, category: "SMP", accent: "#fb7185", motd: "Competitive vanilla-plus battle royale SMP.", description: "A competitive UHC-style battle royale with shrinking borders, custom loot tables and ranked ladders for solo and team play." },
  { id: "s6", name: "Wynncraft", address: "play.wynncraft.com", players: 4800, maxPlayers: 15000, online: true, category: "Modded", accent: "#a78bfa", motd: "The full MMORPG inside Minecraft. Quests, classes, raids.", description: "A complete MMORPG built inside vanilla Minecraft. Four classes, hundreds of quests, professions, guild wars and endgame raids." },
  { id: "s7", name: "2b2t", address: "connect.2b2t.org", players: 1300, maxPlayers: 3000, online: true, category: "Anarchy", accent: "#94a3b8", motd: "The oldest anarchy server. No rules. No mercy.", description: "Running since 2010, 2b2t is the oldest anarchy server in Minecraft. No resets, no rules, no teleport. Pure survival history." },
  { id: "s8", name: "Origin Realms", address: "play.originrealms.com", players: 900, maxPlayers: 6000, online: true, category: "Creative", accent: "#4ade80", motd: "Custom items, furniture and quests in survival.", description: "A survival experience with custom furniture, crops, quests and quality-of-life systems that feel like a natural extension of vanilla." },
  { id: "s9", name: "ManaCube", address: "play.manacube.com", players: 1500, maxPlayers: 8000, online: false, category: "Skyblock", accent: "#f472b6", motd: "Parkour, skyblock and prison with daily rewards.", description: "Parkour leaderboards, olympus prison and skyblock islands with seasonal resets, crates and community build competitions." },
];

export const DISCOVER_TABS: Array<{ id: DiscoverTab; label: string; placeholder: string }> = [
  { id: "modpacks", label: "Modpacks", placeholder: "Search modpacks..." },
  { id: "mods", label: "Mods", placeholder: "Search mods..." },
  { id: "resourcepacks", label: "Resource Packs", placeholder: "Search resource packs..." },
  { id: "datapacks", label: "Data Packs", placeholder: "Search data packs..." },
  { id: "shaders", label: "Shaders", placeholder: "Search shaders..." },
  { id: "servers", label: "Servers", placeholder: "Search servers..." },
];

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

export const MOCK_DISCOVER: DiscoverItem[] = [
  // Modpacks
  { id: "d1", tab: "modpacks", name: "Fabulously Optimized", author: "Fabulously Optimized", description: "Beautiful graphics, speedy performance and familiar features in a simple package. Wilderness Bound alpha!", tags: ["Client", "Lightweight", "Multiplayer", "Optimization"], loader: "Fabric", downloads: 17570000, favorites: 4873, updatedAt: daysAgo(6), iconText: "FO", iconBg: "#e8e0c8", version: "6.4.0" },
  { id: "d2", tab: "modpacks", name: "Zombie Invade 100 Days", author: "FlameFire", description: "僵尸入侵 100 天（高版本终变复制）—— Same as Forge Labs 100 Days Zombie Apocalypse in new Minecraft", tags: ["Client and server", "Challenging", "Combat"], loader: "Forge", downloads: 14650000, favorites: 630, updatedAt: daysAgo(270), iconText: "ZI", iconBg: "#7f1d1d", version: "3.2.1" },
  { id: "d3", tab: "modpacks", name: "Cobblemon Official Modpack [Fabric]", author: "Cobbled Studios", description: "The official modpack of the Cobblemon mod, for Fabric!", tags: ["Client and server", "Adventure", "Lightweight", "Multiplayer"], loader: "Fabric", downloads: 10840000, favorites: 2648, updatedAt: daysAgo(14), iconText: "CB", iconBg: "#dc2626", version: "1.6.1" },
  { id: "d4", tab: "modpacks", name: "COBBLEVERSE - Pokemon Adventure", author: "HIMXVERSE", description: "A story-driven Cobblemon adventure with gyms, quests and an open region to explore with friends.", tags: ["Adventure", "Quests", "Multiplayer"], loader: "Forge", downloads: 8230000, favorites: 1932, updatedAt: daysAgo(21), iconText: "CV", iconBg: "#2563eb", version: "2.9.4" },
  { id: "d5", tab: "modpacks", name: "Better MC [FORGE]", author: "Shadows_of_Fire", description: "The ultimate content modpack — 250+ mods, new bosses, dimensions, dungeons and quality of life.", tags: ["Adventure", "Exploration", "Bosses"], loader: "Forge", downloads: 22100000, favorites: 8912, updatedAt: daysAgo(9), iconText: "BM", iconBg: "#b45309", version: "4.3.0" },
  { id: "d6", tab: "modpacks", name: "DawnCraft", author: "DawnCraft Team", description: "An action RPG modpack with origins, leveling, quests and cinematic boss fights.", tags: ["RPG", "Quests", "Combat"], loader: "Forge", downloads: 9800000, favorites: 3104, updatedAt: daysAgo(33), iconText: "DC", iconBg: "#4c1d95", version: "2.7.0" },
  { id: "d7", tab: "modpacks", name: "Prominence II RPG", author: "Prominence Team", description: "Explore handcrafted dungeons, tame creatures and master magic in this fantasy RPG pack.", tags: ["RPG", "Magic", "Exploration"], loader: "Fabric", downloads: 7400000, favorites: 2210, updatedAt: daysAgo(4), iconText: "P2", iconBg: "#0e7490", version: "2.6.2" },
  { id: "d8", tab: "modpacks", name: "RLCraft", author: "Shivaxi", description: "The legendary hardcore survival pack. Brutal difficulty, thirst, temperature and dragons.", tags: ["Hardcore", "Survival", "Challenging"], loader: "Forge", downloads: 18900000, favorites: 12040, updatedAt: daysAgo(120), iconText: "RL", iconBg: "#166534", version: "2.9.5" },
  // Mods
  { id: "m1", tab: "mods", name: "Sodium", author: "JellySquid", description: "A modern rendering engine that massively boosts frame rates without changing how the game looks.", tags: ["Performance", "Client", "Optimization"], loader: "Fabric", downloads: 45200000, favorites: 18930, updatedAt: daysAgo(3), iconText: "SO", iconBg: "#0284c7", version: "0.6.6" },
  { id: "m2", tab: "mods", name: "Iris Shaders", author: "IrisShaders", description: "Shader support for Sodium with a focus on performance, compatibility and beautiful lighting.", tags: ["Shaders", "Client", "Graphics"], loader: "Fabric", downloads: 31100000, favorites: 14200, updatedAt: daysAgo(5), iconText: "IR", iconBg: "#6d28d9", version: "1.8.0" },
  { id: "m3", tab: "mods", name: "Just Enough Items", author: "mezz", description: "View items, recipes and uses in a clean overlay. The essential recipe companion.", tags: ["Utility", "Client", "QoL"], loader: "Forge", downloads: 389000000, favorites: 22100, updatedAt: daysAgo(11), iconText: "JE", iconBg: "#65a30d", version: "19.8.2" },
  { id: "m4", tab: "mods", name: "Create", author: "simibubi", description: "Aesthetic automation with rotational power, contraptions, trains and endless kinetic creativity.", tags: ["Tech", "Automation", "Building"], loader: "Forge", downloads: 28700000, favorites: 16800, updatedAt: daysAgo(8), iconText: "CR", iconBg: "#b45309", version: "6.0.4" },
  { id: "m5", tab: "mods", name: "Terralith", author: "Starmute", description: "Nearly 100 new biomes and remastered vanilla generation with full vanilla style.", tags: ["Worldgen", "Adventure"], loader: "Fabric", downloads: 15400000, favorites: 7600, updatedAt: daysAgo(16), iconText: "TE", iconBg: "#15803d", version: "2.5.4" },
  { id: "m6", tab: "mods", name: "Lithium", author: "JellySquid", description: "General-purpose optimization mod that improves tick performance across the board.", tags: ["Performance", "Server", "Optimization"], loader: "Fabric", downloads: 19800000, favorites: 5400, updatedAt: daysAgo(7), iconText: "LI", iconBg: "#475569", version: "0.14.0" },
  // Resource packs
  { id: "r1", tab: "resourcepacks", name: "Faithful 32x", author: "Faithful Team", description: "The classic double-resolution pack that keeps the vanilla look, just sharper.", tags: ["Vanilla-like", "32x"], loader: "Client", downloads: 26400000, favorites: 9800, updatedAt: daysAgo(20), iconText: "F3", iconBg: "#92400e", version: "1.21" },
  { id: "r2", tab: "resourcepacks", name: "Bare Bones", author: "RobotPantaloones", description: "The flat, cartoon texture style used in official Minecraft trailers and artwork.", tags: ["Cartoon", "Simplistic"], loader: "Client", downloads: 11900000, favorites: 6200, updatedAt: daysAgo(45), iconText: "BB", iconBg: "#dc2626", version: "3.4" },
  { id: "r3", tab: "resourcepacks", name: "Stay True", author: "hahaihaihack", description: "Subtle default-style improvements with optional files for every taste.", tags: ["Vanilla-like", "QoL"], loader: "Client", downloads: 8300000, favorites: 4100, updatedAt: daysAgo(12), iconText: "ST", iconBg: "#0d9488", version: "2.1" },
  { id: "r4", tab: "resourcepacks", name: "Xali's Enhanced Vanilla", author: "Xalixion", description: "Connected textures, emissive ores and refined details while staying true to vanilla.", tags: ["Vanilla+", "Details"], loader: "Client", downloads: 14700000, favorites: 8900, updatedAt: daysAgo(2), iconText: "XE", iconBg: "#7c2d12", version: "1.9" },
  // Data packs
  { id: "dp1", tab: "datapacks", name: "Terralith Data Pack", author: "Starmute", description: "The vanilla-friendly data pack edition of Terralith world generation.", tags: ["Worldgen", "Vanilla"], loader: "Client and server", downloads: 5200000, favorites: 2900, updatedAt: daysAgo(18), iconText: "TD", iconBg: "#166534", version: "2.5" },
  { id: "dp2", tab: "datapacks", name: "BlazeandCave's Advancements", author: "BlazeandCave", description: "Over 900 new advancements across every dimension and playstyle.", tags: ["Advancements", "Challenges"], loader: "Client and server", downloads: 9800000, favorites: 5100, updatedAt: daysAgo(30), iconText: "BA", iconBg: "#b45309", version: "4.2" },
  { id: "dp3", tab: "datapacks", name: "Vanilla Tweaks", author: "Vanilla Tweaks", description: "Pick-and-mix survival tweaks, crafting recipes and quality-of-life datapacks.", tags: ["QoL", "Survival"], loader: "Client and server", downloads: 12100000, favorites: 6800, updatedAt: daysAgo(6), iconText: "VT", iconBg: "#0369a1", version: "2.0" },
  // Shaders
  { id: "sh1", tab: "shaders", name: "BSL Shaders", author: "capttatsu", description: "Beautiful overhauled lighting, bloom, reflections anduks customisable to any taste.", tags: ["Fantasy", "Vibrant"], loader: "Client", downloads: 23500000, favorites: 12400, updatedAt: daysAgo(25), iconText: "BS", iconBg: "#0891b2", version: "8.4" },
  { id: "sh2", tab: "shaders", name: "Complementary Reimagined", author: "EminGT", description: "The most popular shader pack — striking visuals that preserve vanilla style.", tags: ["Vanilla-like", "Popular"], loader: "Client", downloads: 31200000, favorites: 16900, updatedAt: daysAgo(1), iconText: "CR", iconBg: "#4d7c0f", version: "5.3" },
  { id: "sh3", tab: "shaders", name: "Sildur's Vibrant", author: "Sildur", description: "Extreme visual overhaul with volumetric lighting, godrays and waving foliage.", tags: ["Realistic", "Vibrant"], loader: "Client", downloads: 27800000, favorites: 13700, updatedAt: daysAgo(40), iconText: "SV", iconBg: "#c026d3", version: "1.50" },
  { id: "sh4", tab: "shaders", name: "MakeUp Ultra Fast", author: "JavierGCimpo", description: "The fastest shader pack for low-end PCs — smooth lighting on any hardware.", tags: ["Performance", "Lightweight"], loader: "Client", downloads: 9600000, favorites: 4300, updatedAt: daysAgo(15), iconText: "MU", iconBg: "#334155", version: "9.1" },
  // Servers
  { id: "sv1", tab: "servers", name: "Hypixel Network", author: "Hypixel Inc.", description: "SkyBlock, Bed Wars, SkyWars and 30+ minigames on the world's largest server.", tags: ["Minigames", "SkyBlock", "PvP"], loader: "Client and server", downloads: 35000, favorites: 9200, updatedAt: daysAgo(0), iconText: "HY", iconBg: "#f5b524", version: "1.8–1.21" },
  { id: "sv2", tab: "servers", name: "DonutSMP", author: "DonutSMP", description: "Hardcore economy SMP with auctions, dungeons and a ruthless player market.", tags: ["SMP", "Economy", "Hardcore"], loader: "Client and server", downloads: 32000, favorites: 7400, updatedAt: daysAgo(0), iconText: "DO", iconBg: "#38bdf8", version: "1.20–1.21" },
  { id: "sv3", tab: "servers", name: "Wynncraft", author: "Wynncraft Team", description: "A full MMORPG in Minecraft with classes, quests, guilds and raids.", tags: ["MMORPG", "Quests", "Adventure"], loader: "Client and server", downloads: 4800, favorites: 5100, updatedAt: daysAgo(1), iconText: "WY", iconBg: "#a78bfa", version: "1.20" },
];

export const MOCK_SKINS: SavedSkin[] = [
  { id: "sk1", name: "Crimson Hoodie", palette: "crimson-hoodie", selected: true, addedAt: "2026-09-10" },
  { id: "sk2", name: "Agent Suit", palette: "suit", selected: false, addedAt: "2026-09-08" },
  { id: "sk3", name: "Ender Walker", palette: "ender", selected: false, addedAt: "2026-09-02" },
  { id: "sk4", name: "Arctic Explorer", palette: "arctic", selected: false, addedAt: "2026-08-28" },
];

export const SKIN_GROUPS: SkinGroup[] = [
  { id: "g1", title: "Default skins", count: 18 },
  { id: "g2", title: "MINECON Earth 2017", count: 6 },
  { id: "g3", title: "Builders & Biomes", count: 8 },
  { id: "g4", title: "Striding Hero", count: 4 },
  { id: "g5", title: "The Garden Awakens", count: 5 },
  { id: "g6", title: "Chase the Skies", count: 7 },
  { id: "g7", title: "The Copper Age", count: 6 },
  { id: "g8", title: "Mounts of Mayhem", count: 9 },
];

export const MOCK_ACCOUNTS: Account[] = [
  { id: "a1", username: "HackerBoy_", type: "offline", online: false, added: "13/09/2026", active: false },
  { id: "a2", username: "RynexPlays", type: "offline", online: false, added: "14/09/2026", active: true },
  { id: "a3", username: "MagMad", type: "microsoft", online: true, added: "02/08/2026", active: false },
];

export const MOCK_NEWS: NewsItem[] = [
  { id: "n1", title: "COSMETICS", subtitle: "New capes, emotes & cloaks just dropped", image: "/images/news-cosmetics-superheroes.jpg", tag: "Update", date: "Sep 24" },
  { id: "n2", title: "GIVEAWAYS", subtitle: "Weekly Discord drops — ranks, capes & more", image: "/images/news-giveaways.png", tag: "Community", date: "Sep 22" },
];

export const MOCK_FRIENDS: Friend[] = [
  { id: "f1", name: "RealCorven", status: "In Launcher", hue: 350, playing: false },
  { id: "f2", name: "HackerBoy_", status: "Playing 1.21.11", hue: 150, playing: true },
  { id: "f3", name: "Zoxi_XD", status: "In Launcher", hue: 210, playing: false },
  { id: "f4", name: "SenpaiSpider", status: "Playing 1.20.1", hue: 45, playing: true },
];

export const JAVA_RUNTIMES = [
  { id: "bundled-25", label: "Bundled Java 25 JDK (Temurin)", recommended: true, version: "25.0.4.1+1-LTS", managed: true },
  { id: "bundled-21", label: "Bundled Java 21 JRE (Temurin)", recommended: false, version: "21.0.6+7-LTS", managed: true },
  { id: "system-21", label: "System Java — /usr/lib/jvm/java-21", recommended: false, version: "21.0.4", managed: false },
  { id: "system-17", label: "System Java — /usr/lib/jvm/java-17", recommended: false, version: "17.0.12", managed: false },
];

export const STORAGE_DIRS = [
  { id: "install", name: "Install Directory", path: "C:\\Users\\omeng\\AppData\\Local\\ZeroClient", icon: "hdd", canChange: false },
  { id: "gamedata", name: "Game Data Directory", path: "C:\\Users\\omeng\\AppData\\Roaming\\.fastclient", icon: "gamepad", canChange: true },
  { id: "config", name: "Configuration Directory", path: "C:\\Users\\omeng\\AppData\\Roaming\\ZeroClient", icon: "settings", canChange: false },
  { id: "java", name: "Java Directory", path: "C:\\Users\\omeng\\AppData\\Roaming\\ZeroClient\\runtimes", icon: "coffee", canChange: false },
  { id: "logs", name: "Logs Directory", path: "C:\\Users\\omeng\\AppData\\Roaming\\ZeroClient\\logs", icon: "file", canChange: false },
] as const;
