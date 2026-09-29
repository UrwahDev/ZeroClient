export {};

declare global {
  interface Window {
    peraDesktop?: {
      platform: NodeJS.Platform;
      minimize: () => Promise<void>;
      maximize: () => Promise<void>;
      close: () => Promise<void>;
      storeRead: <T>() => Promise<T | null>;
      storeWrite: (data: unknown) => Promise<boolean>;
      authSessionRead: <T>() => Promise<T | null>;
      authSessionWrite: (data: unknown) => Promise<boolean>;
      authSessionClear: () => Promise<boolean>;
      pickFile: (options?: { title?: string; filters?: Array<{ name: string; extensions: string[] }> }) => Promise<{ path: string; name: string; size: number } | null>;
      pickFolder: (options?: { title?: string }) => Promise<{ path: string; name: string } | null>;
      openPath: (targetPath: string) => Promise<string>;
      showItemInFolder: (targetPath: string) => Promise<boolean>;
      ensureProfileFolders: (profileId: string) => Promise<{ path: string }>;
      scanProfileContent: <T>(payload: { profileId?: string; path?: string; projectTitle?: string; modpackItem?: unknown }) => Promise<T>;
      importModpack: <T>(payload: { path: string }) => Promise<T>;
      deleteProfileFiles: (profileId: string) => Promise<boolean>;
      resolveContentIcon: <T>(payload: {
        cachedIconPath?: string | null;
        localIconPath?: string | null;
        remoteIconUrl?: string | null;
        iconUrl?: string | null;
        modrinthProjectId?: string | null;
        cacheKey?: string;
        forceRefresh?: boolean;
      }) => Promise<T>;
      installModrinthContent: <T>(payload: unknown) => Promise<T>;
      uninstallModrinthContent: <T>(payload: unknown) => Promise<T>;
      cancelContentInstall: (installId: string) => Promise<boolean>;
      onContentInstallProgress: (callback: (update: {
        installId: string;
        phase?: string;
        message?: string;
        currentProject?: string;
        currentFile?: string;
        fileProgress?: number;
        completedFiles?: number;
        totalFiles?: number;
        progress?: number;
        error?: string;
        result?: unknown;
      }) => void) => () => void;
      installMinecraftVersion: <T>(payload: {
        profileId: string;
        profile: { id: string; name: string; version: string; loader: string };
        installId: string;
        repair?: boolean;
        concurrency?: number;
      }) => Promise<T>;
      getMinecraftInstallation: <T>(payload: { profileId: string; versionId?: string }) => Promise<T | null>;
      launchMinecraft: <T>(payload: {
        launchId: string;
        profileId: string;
        profile: { id: string; name: string; version: string; loader: string };
        settings?: { memoryGB?: number; jvmArgs?: string; javaRuntimeId?: string };
        account?: { username?: string; uuid?: string };
        command?: string;
        args?: string[];
      }) => Promise<T>;
      stopMinecraft: (payload: { profileId: string }) => Promise<boolean>;
      cancelMinecraftInstall: (installId: string) => Promise<boolean>;
      onMinecraftInstallProgress: (callback: (update: {
        installId: string;
        phase?: string;
        message?: string;
        currentFile?: string;
        fileProgress?: number;
        completedFiles?: number;
        totalFiles?: number;
        progress?: number;
        error?: string;
        result?: unknown;
      }) => void) => () => void;
      onMinecraftLaunchUpdate: (callback: (update: {
        launchId: string;
        status?: "running" | "closed" | "error";
        startedAt?: number;
        endedAt?: number;
        code?: number;
        signal?: string | null;
        error?: string;
        gameMode?: "running" | "singleplayer" | "multiplayer";
        minecraftServer?: string | null;
      }) => void) => () => void;
      downloadFile: <T>(payload: {
        downloadId: string;
        url: string;
        destinationPath: string;
        expected?: { size?: number; hashes?: Record<string, string>; filename?: string; path?: string };
      }) => Promise<T>;
      cancelDownload: (downloadId: string) => Promise<boolean>;
      onDownloadProgress: (callback: (update: {
        downloadId: string;
        phase?: string;
        message?: string;
        receivedBytes?: number;
        totalBytes?: number;
        progress?: number;
        path?: string;
        error?: string;
      }) => void) => () => void;
      installModrinthModpack: <T>(payload: unknown) => Promise<T>;
      cancelModrinthInstall: (installId: string) => Promise<boolean>;
      onInstallProgress: (callback: (update: {
        installId: string;
        phase?: string;
        message?: string;
        currentFile?: string;
        fileProgress?: number;
        progress?: number;
        completedFiles?: number;
        totalFiles?: number;
        logs?: string[];
        result?: unknown;
      }) => void) => () => void;
      setDiscordPresenceEnabled: (enabled: boolean) => Promise<boolean>;
      updateDiscordActivity: (payload: {
        details?: string;
        state?: string;
        startTimestamp?: number;
        largeImageKey?: string;
        largeImageText?: string;
        smallImageKey?: string;
        smallImageText?: string;
      }) => Promise<boolean>;
      clearDiscordActivity: () => Promise<boolean>;
      showDesktopNotification: (payload: { title: string; body?: string; silent?: boolean }) => Promise<boolean>;
    };
  }
}
