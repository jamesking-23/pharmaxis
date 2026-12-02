// Extends app.json with values injected by CI (.github/workflows/android-release.yml):
//   ANDROID_VERSION_CODE  monotonically increasing build number (GitHub run number)
//   PHARMAXIS_SIGNING     "upload-key" or "debug-key" — the in-app updater only offers
//                         releases signed with the same key, since Android rejects others.
//   PHARMAXIS_E2E         "1" for the emulator test build: allows plain-HTTP traffic to the local
//                         test database (http://10.0.2.2:54321). Never set for release builds.
module.exports = ({ config }) => {
  const versionCode = Number(process.env.ANDROID_VERSION_CODE || config.android?.versionCode || 1);
  const e2e = process.env.PHARMAXIS_E2E === "1";
  const buildProperties = [
    "expo-build-properties",
    {
      android: {
        // Smaller APK: R8 code minification and unused-resource removal in release builds.
        enableMinifyInReleaseBuilds: true,
        enableShrinkResourcesInReleaseBuilds: true,
        ...(e2e ? { usesCleartextTraffic: true } : {}),
      },
    },
  ];
  return {
    ...config,
    plugins: [...(config.plugins ?? []), buildProperties],
    android: { ...config.android, versionCode },
    extra: {
      ...config.extra,
      buildNumber: versionCode,
      signing: process.env.PHARMAXIS_SIGNING || "debug-key",
      // The emulator test build must not offer itself an "update" from the published releases.
      ...(e2e ? {} : { updateFeedUrl: "https://api.github.com/repos/jamesking-23/pharmaxis/releases?per_page=30" }),
      releasesPageUrl: "https://github.com/jamesking-23/pharmaxis/releases",
    },
  };
};
