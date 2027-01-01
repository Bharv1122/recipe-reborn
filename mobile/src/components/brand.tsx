import { useCallback, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { colors } from '@/theme';

export function BrandTitle() {
  return <View accessible accessibilityRole="header" accessibilityLabel="Recipe Reborn" style={styles.brand}>
    <Image source={require('@/assets/images/chase-mark.png')} style={styles.mark} />
    <Text style={styles.name}>Recipe Reborn</Text>
  </View>;
}

const columns = 6, frames = 36, resting = 1;
// Plays once each time the menu opens; stays still when motion is reduced.
export function ChaseDogs() {
  const [width, setWidth] = useState(0);
  const [frame, setFrame] = useState(resting);
  useFocusEffect(useCallback(() => {
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then(reduced => {
      if (!active || reduced) return;
      let next = 0;
      timer = setInterval(() => {
        if (next >= frames) { clearInterval(timer); setFrame(resting); return; }
        setFrame(next++);
      }, 90);
    });
    return () => { active = false; clearInterval(timer); setFrame(resting); };
  }, []));
  const height = width * 310 / 640;
  return <View accessible accessibilityRole="image" accessibilityLabel="Two dogs in chef hats" style={styles.dogs} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {width ? <Image source={require('@/assets/images/chase.webp')} contentFit="fill" style={{ position: 'absolute', width: width * columns, height: height * columns, left: -(frame % columns) * width, top: -Math.floor(frame / columns) * height }} /> : null}
  </View>;
}
const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 }, mark: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: colors.white },
  name: { color: colors.brown, fontSize: 24, fontStyle: 'italic', fontWeight: '700', fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }) },
  dogs: { width: '86%', aspectRatio: 640 / 310, alignSelf: 'center', overflow: 'hidden', marginTop: -6, marginBottom: -8 },
});
