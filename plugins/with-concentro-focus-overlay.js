const { AndroidConfig, withAndroidManifest } = require("@expo/config-plugins");

const OVERLAY_PERMISSION = "android.permission.SYSTEM_ALERT_WINDOW";

module.exports = function withConcentroFocusOverlay(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults;

    AndroidConfig.Permissions.addPermission(manifest, OVERLAY_PERMISSION);

    return config;
  });
};
