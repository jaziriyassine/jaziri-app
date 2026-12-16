const { withAndroidManifest, withMainActivity, withDangerousMod, AndroidConfig } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * withAndroidTV
 * -------------
 * يضيف تلقائيًا (عند "expo prebuild") كل ما يحتاجه التطبيق ليعمل بشكل صحيح
 * كتطبيق Android TV حقيقي:
 *
 * 1. AndroidManifest: ميزة leanback + intent-filter لإطلاق التطبيق من واجهة
 *    التلفزيون (Leanback Launcher) بالإضافة إلى اللانشر العادي للهاتف.
 * 2. HardwareKeyModule (Java) + HardwareKeyPackage: موديول أصلي صغير يلتقط
 *    أزرار الريموت الفعلية (خصوصًا CHANNEL_UP=166 وCHANNEL_DOWN=167 التي لا
 *    تصل عادة إلى JS في React Native) ويبثّها كحدث "HardwareKeyEvent" عبر
 *    DeviceEventEmitter، يستهلكه utils/tv/InputManager.ts.
 * 3. تعديل MainActivity.onKeyDown لتمرير كل ضغطة إلى الموديول.
 */
function withAndroidTVManifest(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    manifest['uses-feature'] = manifest['uses-feature'] ?? [];
    const addFeature = (name, required) => {
      if (manifest['uses-feature'].some((f) => f.$['android:name'] === name)) return;
      manifest['uses-feature'].push({ $: { 'android:name': name, 'android:required': String(required) } });
    };
    addFeature('android.software.leanback', false);
    addFeature('android.hardware.touchscreen', false);

    const mainApplication = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
    const mainActivity = (mainApplication.activity ?? []).find(
      (activity) => activity.$['android:name'] === '.MainActivity',
    );
    if (mainActivity) {
      const intentFilters = mainActivity['intent-filter'] ?? [];
      const hasLeanback = intentFilters.some((filter) =>
        (filter.category ?? []).some((cat) => cat.$['android:name'] === 'android.intent.category.LEANBACK_LAUNCHER'),
      );
      if (!hasLeanback) {
        intentFilters.push({
          action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
          category: [{ $: { 'android:name': 'android.intent.category.LEANBACK_LAUNCHER' } }],
        });
        mainActivity['intent-filter'] = intentFilters;
      }
    }
    return config;
  });
}

function withHardwareKeyModuleFiles(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const packageName = config.android?.package;
      if (!packageName) return config;
      const projectRoot = config.modRequest.projectRoot;
      const packagePath = packageName.replace(/\./g, path.sep);
      const javaDir = path.join(projectRoot, 'android', 'app', 'src', 'main', 'java', packagePath);
      fs.mkdirSync(javaDir, { recursive: true });

      const modulePath = path.join(javaDir, 'HardwareKeyModule.java');
      fs.writeFileSync(modulePath, hardwareKeyModuleJava(packageName));

      const packagePathFile = path.join(javaDir, 'HardwareKeyPackage.java');
      fs.writeFileSync(packagePathFile, hardwareKeyPackageJava(packageName));

      return config;
    },
  ]);
}

function withMainActivityKeyForwarding(config) {
  return withMainActivity(config, (config) => {
    const isKotlin = config.modResults.language === 'kt';
    let contents = config.modResults.contents;

    if (isKotlin) {
      if (!contents.includes('HardwareKeyModule.emit')) {
        contents = contents.replace(
          /class MainActivity[^\{]*\{/,
          (match) => `${match}
  override fun onKeyDown(keyCode: Int, event: android.view.KeyEvent?): Boolean {
    HardwareKeyModule.emit(keyCode, "down", event?.repeatCount ?: 0, event?.eventTime ?: android.os.SystemClock.uptimeMillis())
    return super.onKeyDown(keyCode, event)
  }

  override fun onKeyUp(keyCode: Int, event: android.view.KeyEvent?): Boolean {
    HardwareKeyModule.emit(keyCode, "up", event?.repeatCount ?: 0, event?.eventTime ?: android.os.SystemClock.uptimeMillis())
    return super.onKeyUp(keyCode, event)
  }
`,
        );
      }
    } else if (!contents.includes('HardwareKeyModule.emit')) {
      contents = contents.replace(
        /public class MainActivity[^\{]*\{/,
        (match) => `${match}
  @Override
  public boolean onKeyDown(int keyCode, android.view.KeyEvent event) {
    HardwareKeyModule.emit(keyCode, "down", event != null ? event.getRepeatCount() : 0, event != null ? event.getEventTime() : android.os.SystemClock.uptimeMillis());
    return super.onKeyDown(keyCode, event);
  }

  @Override
  public boolean onKeyUp(int keyCode, android.view.KeyEvent event) {
    HardwareKeyModule.emit(keyCode, "up", event != null ? event.getRepeatCount() : 0, event != null ? event.getEventTime() : android.os.SystemClock.uptimeMillis());
    return super.onKeyUp(keyCode, event);
  }
`,
      );
    }
    config.modResults.contents = contents;
    return config;
  });
}

function withPackageRegistration(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const packageName = config.android?.package;
      if (!packageName) return config;
      const projectRoot = config.modRequest.projectRoot;
      const packagePath = packageName.replace(/\./g, path.sep);
      const mainApplicationPathJava = path.join(projectRoot, 'android', 'app', 'src', 'main', 'java', packagePath, 'MainApplication.java');
      const mainApplicationPathKt = path.join(projectRoot, 'android', 'app', 'src', 'main', 'java', packagePath, 'MainApplication.kt');
      const target = fs.existsSync(mainApplicationPathKt) ? mainApplicationPathKt : mainApplicationPathJava;
      if (!fs.existsSync(target)) return config;
      let contents = fs.readFileSync(target, 'utf8');
      if (!contents.includes('HardwareKeyPackage')) {
        contents = contents.replace(
          /(packages\.add\([^\n]*\)\s*\n)(\s*return packages)/,
          `$1      packages.add(new HardwareKeyPackage());\n$2`,
        );
        // Kotlin variant fallback (list literal style)
        if (!contents.includes('HardwareKeyPackage')) {
          contents = contents.replace(
            /(return\s+PackageList\(this\)\.packages)/,
            `val packages = $1.toMutableList()\n            packages.add(HardwareKeyPackage())\n            return packages`,
          );
        }
        fs.writeFileSync(target, contents);
      }
      return config;
    },
  ]);
}

function hardwareKeyModuleJava(packageName) {
  return `package ${packageName};

import androidx.annotation.Nullable;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;

/**
 * موديول أصلي صغير يبثّ أزرار الريموت الفعلية (خصوصًا CH+/CH-) إلى JS.
 * أُنشئ تلقائيًا عبر plugins/withAndroidTV.js عند "expo prebuild" — لا تُعدّله
 * يدويًا لأن أي "expo prebuild" لاحق سيعيد كتابته.
 */
public class HardwareKeyModule extends ReactContextBaseJavaModule {
  private static ReactApplicationContext staticContext;

  public HardwareKeyModule(ReactApplicationContext context) {
    super(context);
    staticContext = context;
  }

  @Override
  public String getName() {
    return "HardwareKeyModule";
  }

  public static void emit(int keyCode, String action) {
    emit(keyCode, action, 0, android.os.SystemClock.uptimeMillis());
  }

  public static void emit(int keyCode, String action, int repeatCount, long eventTime) {
    if (staticContext == null || !staticContext.hasActiveReactInstance()) return;
    WritableMap params = Arguments.createMap();
    params.putInt("keyCode", keyCode);
    params.putString("action", action);
    params.putInt("repeatCount", repeatCount);
    params.putDouble("eventTime", (double) eventTime);
    staticContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
        .emit("HardwareKeyEvent", params);
  }

  // مطلوب من React Native لموديولات الأحداث حتى لو ما استُعملتش مباشرة من JS.
  @ReactMethod
  public void addListener(String eventName) {}

  @ReactMethod
  public void removeListeners(Integer count) {}
}
`;
}

function hardwareKeyPackageJava(packageName) {
  return `package ${packageName};

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.uimanager.ViewManager;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class HardwareKeyPackage implements ReactPackage {
  @Override
  public List<NativeModule> createNativeModules(ReactApplicationContext reactContext) {
    List<NativeModule> modules = new ArrayList<>();
    modules.add(new HardwareKeyModule(reactContext));
    return modules;
  }

  @Override
  public List<ViewManager> createViewManagers(ReactApplicationContext reactContext) {
    return Collections.emptyList();
  }
}
`;
}

module.exports = function withAndroidTV(config) {
  config = withAndroidTVManifest(config);
  config = withHardwareKeyModuleFiles(config);
  config = withPackageRegistration(config);
  config = withMainActivityKeyForwarding(config);
  return config;
};
