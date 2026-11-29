// Expo config plugin: sign Android release builds with an upload key supplied at
// build time. Nothing secret lives in the repository — the keystore path, alias
// and passwords come from Gradle properties (e.g. ~/.gradle/gradle.properties)
// or environment variables:
//   PHARMAXIS_UPLOAD_STORE_FILE, PHARMAXIS_UPLOAD_KEY_ALIAS,
//   PHARMAXIS_UPLOAD_STORE_PASSWORD, PHARMAXIS_UPLOAD_KEY_PASSWORD
// Without them, release builds fall back to the debug key (never publish those).
const { withAppBuildGradle } = require("expo/config-plugins");

const MARKER = "// pharmaxis-release-signing";

const signingBlock = `
    ${MARKER}
    def pxProp = { String name -> findProperty(name) ?: System.getenv(name) }
    def pxStoreFile = pxProp('PHARMAXIS_UPLOAD_STORE_FILE')
    if (pxStoreFile) {
        signingConfigs {
            release {
                storeFile file(pxStoreFile)
                storePassword pxProp('PHARMAXIS_UPLOAD_STORE_PASSWORD')
                keyAlias pxProp('PHARMAXIS_UPLOAD_KEY_ALIAS')
                keyPassword pxProp('PHARMAXIS_UPLOAD_KEY_PASSWORD')
            }
        }
        buildTypes.release.signingConfig signingConfigs.release
    } else {
        logger.warn('PharmAxis: PHARMAXIS_UPLOAD_STORE_FILE not set; release build is signed with the DEBUG key.')
    }
`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (!src.includes(MARKER)) {
      // Append inside a second android {} block so it runs after buildTypes are defined.
      src += `\nandroid {${signingBlock}}\n`;
    }
    cfg.modResults.contents = src;
    return cfg;
  });
};
