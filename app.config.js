const { existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { withAppBuildGradle, withMainApplication } = require('expo/config-plugins');

function withStandaloneDebug(config) {
  config = withAppBuildGradle(config, (result) => {
    const reactBlock = /^react\s*\{/m;
    const source = result.modResults.contents;
    if (!reactBlock.test(source)) throw new Error('Could not locate the Android React Gradle block');
    // By default assembleDebug expects a running Metro server.
    result.modResults.contents = source.replace(reactBlock, '$&\n    debuggableVariants = []');
    return result;
  });
  return withMainApplication(config, (result) => {
    const devSupport = /(override fun getUseDeveloperSupport\(\): Boolean\s*=\s*)BuildConfig\.DEBUG/;
    const source = result.modResults.contents;
    if (!devSupport.test(source)) throw new Error('Could not locate Android developer support setting');
    result.modResults.contents = source.replace(devSupport, '$1false');
    return result;
  });
}

module.exports = ({ config }) => {
  const logo = [config.icon, './src/assets/icon.png'].find((path) => path && existsSync(resolve(__dirname, path)));
  if (logo) {
    config.icon = logo;
    config.splash = { ...config.splash, image: logo };
    config.android = {
      ...config.android,
      adaptiveIcon: { ...config.android.adaptiveIcon, foregroundImage: logo },
    };
  } else {
    delete config.icon;
    delete config.splash.image;
    delete config.android.adaptiveIcon.foregroundImage;
  }

  const baseUrl = process.env.PAGES_BASE_PATH;
  if (baseUrl) config.experiments = { ...config.experiments, baseUrl };
  if (process.env.WHATTOCOOK_STANDALONE_DEBUG === '1') config = withStandaloneDebug(config);
  return config;
};
