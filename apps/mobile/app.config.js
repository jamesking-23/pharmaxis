// Extends app.json with values injected by CI (.github/workflows/android-release.yml):
//   ANDROID_VERSION_CODE  monotonically increasing build number (GitHub run number)
//   PHARMAXIS_SIGNING     "upload-key" or "debug-key" — the in-app updater only offers
//                         releases signed with the same key, since Android rejects others.
module.exports = ({ config }) => {
  const versionCode = Number(process.env.ANDROID_VERSION_CODE || config.android?.versionCode || 1);
  return {
    ...config,
    android: { ...config.android, versionCode },
    extra: {
      ...config.extra,
      buildNumber: versionCode,
      signing: process.env.PHARMAXIS_SIGNING || "debug-key",
      updateFeedUrl: "https://api.github.com/repos/jamesking-23/pharmaxis/releases?per_page=30",
      releasesPageUrl: "https://github.com/jamesking-23/pharmaxis/releases",
    },
  };
};
