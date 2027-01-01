const { withAppBuildGradle } = require('@expo/config-plugins');

// يوقّع نسخة release بمفتاحك الخاص ويأخذ versionCode من متغيرات البيئة.
// كلمات المرور تُقرأ وقت البناء ولا تُكتب في أي ملف.
module.exports = (config) =>
  withAppBuildGradle(config, (cfg) => {
    let gradle = cfg.modResults.contents;
    if (gradle.includes('JAZIRI_KEYSTORE_PATH')) return cfg;

    const replace = (pattern, value) => {
      if (!pattern.test(gradle)) {
        throw new Error(`withReleaseSigning: لم أجد ${pattern} في build.gradle`);
      }
      gradle = gradle.replace(pattern, value);
    };

    replace(/versionCode \d+/, 'versionCode((System.getenv("VERSION_CODE") ?: "1").toInteger())');

    replace(
      /signingConfigs \{/,
      `signingConfigs {
        if (System.getenv("JAZIRI_KEYSTORE_PATH")) {
            release {
                storeFile file(System.getenv("JAZIRI_KEYSTORE_PATH"))
                storePassword System.getenv("JAZIRI_KEYSTORE_PASSWORD")
                keyAlias System.getenv("JAZIRI_KEY_ALIAS")
                keyPassword System.getenv("JAZIRI_KEY_PASSWORD")
            }
        }`,
    );

    // داخل buildTypes.release فقط.
    replace(
      /(buildTypes \{[\s\S]*?\brelease \{[\s\S]*?)signingConfig signingConfigs\.debug/,
      '$1signingConfig System.getenv("JAZIRI_KEYSTORE_PATH") ? signingConfigs.release : signingConfigs.debug',
    );

    cfg.modResults.contents = gradle;
    return cfg;
  });
