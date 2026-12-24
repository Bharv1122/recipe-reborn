import type { ExpoConfig, ConfigContext } from 'expo/config';

if (process.env.EAS_BUILD_PLATFORM === 'ios' && ['production', 'ios-store'].includes(process.env.EAS_BUILD_PROFILE || '') &&
    !process.env.EXPO_PUBLIC_SANDBOX_API_BASE_URL) {
  throw new Error('Set a separate sandbox API for TestFlight and App Review before building for iOS.');
}

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: process.env.EXPO_PUBLIC_APP_NAME || 'Recipe Reborn',
  slug: 'recipereborn',
  owner: 'reciperebornmobile',
  platforms: ['ios', 'android'],
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'recipereborn',
  userInterfaceStyle: 'light',
  icon: './assets/images/recipe-reborn-icon.png',
  ios: {
    supportsTablet: false,
    buildNumber: '36',
    bundleIdentifier: process.env.EXPO_IOS_BUNDLE_IDENTIFIER || 'com.recipereborn.app',
    associatedDomains: ['applinks:recipereborn.com'],
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSCameraUsageDescription: 'Scan food labels and barcodes, or photograph your pantry for recipe suggestions.',
      NSPhotoLibraryUsageDescription: 'Choose food-label or pantry photos to analyze in Recipe Reborn.',
    },
  },
  android: {
    package: process.env.EXPO_ANDROID_PACKAGE || 'com.recipereborn.app',
    versionCode: 33,
    softwareKeyboardLayoutMode: 'resize',
    adaptiveIcon: {
      foregroundImage: './assets/images/recipe-reborn-android-foreground.png',
      backgroundColor: '#064E3B',
      monochromeImage: './assets/images/recipe-reborn-android-monochrome.png',
    },
    permissions: ['CAMERA', 'POST_NOTIFICATIONS', 'RECORD_AUDIO'],
    intentFilters: [{
      action: 'VIEW',
      autoVerify: true,
      data: [{ scheme: 'https', host: 'recipereborn.com', pathPrefix: '/reset-password' }],
      category: ['BROWSABLE', 'DEFAULT'],
    }],
  },
  plugins: [
    'expo-router',
    'expo-image',
    ['expo-build-properties', { ios: { enableSceneSupport: true } }],
    [
      'expo-splash-screen',
      { image: './assets/images/recipe-reborn-logo.png', imageWidth: 120, resizeMode: 'contain', backgroundColor: '#FFF8EC' },
    ],
    ['expo-secure-store', { configureAndroidBackup: true }],
    'expo-sqlite',
    ['expo-audio', { microphonePermission: 'Speak ingredients and cooking questions in Recipe Reborn.', recordAudioAndroid: true, enableBackgroundPlayback: false, enableBackgroundRecording: false }],
    [
      'expo-camera',
      {
        cameraPermission: 'Scan food labels and barcodes, or photograph your pantry for recipe suggestions.',
        recordAudioAndroid: false,
        barcodeScannerEnabled: true,
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission: 'Choose food-label or pantry photos to analyze in Recipe Reborn.',
        cameraPermission: 'Scan food labels and barcodes, or photograph your pantry for recipe suggestions.',
        microphonePermission: 'Speak ingredients and cooking questions in Recipe Reborn.',
      },
    ],
    ['expo-notifications', { color: '#0B6B3A' }],
    './plugins/with-optional-microphone',
  ],
  experiments: { typedRoutes: true },
  extra: {
    sandboxApiBaseUrl: process.env.EXPO_PUBLIC_SANDBOX_API_BASE_URL,
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL || 'https://recipereborn.com',
    eas: {
      projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID || '56cc462a-d0a6-4cc7-8ca8-907bcb76f2fd',
    },
  },
});
