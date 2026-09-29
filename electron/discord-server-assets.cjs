"use strict";

/**
 * Discord Rich Presence can only use image assets uploaded to the Discord
 * application for this launcher. Add aliases here after uploading the asset in
 * the Discord Developer Portal. Host matching is case-insensitive and includes
 * subdomains of an entry.
 */
const DISCORD_SERVER_ASSETS = [
  {
    hosts: ["minemen.club", "play.minemen.club", "eu.minemen.club", "mc.minemen.club"],
    name: "Minemen Club",
    asset: "minemen",
  },
  {
    hosts: ["hypixel.net", "mc.hypixel.net"],
    name: "Hypixel",
    asset: "hypixel",
  },
  {
    hosts: ["mccisland.net", "play.mccisland.net"],
    name: "MCC Island",
    asset: "mccisland",
  },
  {
    hosts: ["mineplex.com", "us.mineplex.com", "eu.mineplex.com"],
    name: "Mineplex",
    asset: "mineplex",
  },
  {
    hosts: ["donutsmp.net", "donut-smp.net"],
    name: "DonutSMP",
    asset: "donutsmp",
  },
  {
    hosts: ["hoplite.gg", "play.hoplite.gg"],
    name: "Hoplite",
    asset: "hoplite",
  },
];

module.exports = {
  DISCORD_SERVER_ASSETS,
};