export const JAVA_RUNTIMES = [
  { id: "bundled-25", label: "Bundled Java 25 JDK (Temurin)", recommended: true, version: "25 LTS", managed: true },
  { id: "bundled-21", label: "Bundled Java 21 JRE (Temurin)", recommended: false, version: "21 LTS", managed: true },
] as const;

export const STORAGE_DIRECTORIES = [
  { id: "gamedata", name: "Game Data Directory", icon: "gamepad", canChange: true },
  { id: "logs", name: "Logs Directory", icon: "file", canChange: false },
] as const;