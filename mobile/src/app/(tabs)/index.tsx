import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { cookingIdeaForDate, cookingTips } from '@/content/cooking-ideas';
import { useRouter } from 'expo-router';
import { ChaseDogs } from '@/components/brand';
import { VoiceCommand } from '@/components/voice-command';
import { Button, Card, Screen } from '@/components/ui';
import { addToShoppingList } from '@/services/shopping-add';
import { colors } from '@/theme';

export default function HomeScreen() {
  const router = useRouter();
  const [tipIndex, setTipIndex] = useState(0);
  const [notice, setNotice] = useState('');
  const idea = cookingIdeaForDate(new Date());
  const choices = [
    { title: 'Use my ingredients', icon: '🥕', go: () => router.push({ pathname: '/generate', params: { source: 'pantry' } }) },
    { title: 'Choose a dish', icon: '🍲', go: () => router.push({ pathname: '/generate', params: { source: 'dish' } }) },
    { title: 'Plan my meals', icon: '📅', go: () => router.push('/(tabs)/plans') },
    { title: 'Import a recipe', icon: '📥', go: () => router.push('/import-recipe') },
    { title: 'Ask AI Chef', icon: '👨‍🍳', wide: true, go: () => router.push('/chat') },
  ];
  const add = (items: string[]) => {
    setNotice('');
    addToShoppingList(items).then(list => setNotice(`Added ${items.join(', ')} to ${list.name}.`), value => setNotice(value instanceof Error ? value.message : 'Could not add to your list.'));
  };
  return <Screen><ScrollView contentContainerStyle={styles.content}>
    <View style={styles.hero}>
      <Text accessibilityRole="header" style={styles.title}>What <Text style={styles.junk}>junk</Text> are we chasing?</Text>
      <ChaseDogs />
      <Button label="Scan a package" onPress={() => router.push('/(tabs)/scan')} />
    </View>
    <View style={styles.tiles}>{choices.map(choice => <Pressable key={choice.title} accessibilityRole="button" accessibilityLabel={choice.title} onPress={choice.go} style={({ pressed }) => [styles.tile, choice.wide && styles.wide, pressed && styles.pressed]}>
      <Text accessible={false} style={styles.icon}>{choice.icon}</Text><Text style={styles.tileText}>{choice.title}</Text>
    </Pressable>)}</View>
    <Card>
      <VoiceCommand context={{ screen: 'menu' }} example="Add eggs to my shopping list" onCommand={command => {
        if (command.type !== 'add-new') return null;
        add(command.items); return `Adding ${command.items.join(', ')}…`;
      }} />
      {notice ? <Text accessibilityLiveRegion="polite" style={styles.body}>{notice}</Text> : null}
    </Card>
    <Card><Text style={styles.cardTitle}>New here?</Text><Text style={styles.body}>Practice with a sample package. Nothing is saved.</Text><Button label="Try a sample" secondary onPress={() => router.push('/walkthrough')} /></Card>
    <Card>
      <Text accessibilityRole="header" style={styles.cardTitle}>This week’s cooking idea</Text><Text style={styles.body}>{idea.title}: {idea.prompt}.</Text>
      <Button label="Explore this idea" secondary onPress={() => router.push({ pathname: '/generate', params: { source: 'dish', idea: idea.prompt } })} />
      <Text accessibilityLiveRegion="polite" style={styles.body}>Tip: {cookingTips[tipIndex]}</Text>
      <Pressable accessibilityRole="button" onPress={() => setTipIndex(index => (index + 1) % cookingTips.length)} style={styles.next}><Text style={styles.link}>Next tip</Text></Pressable>
    </Card>
  </ScrollView></Screen>;
}
const styles = StyleSheet.create({
  content: { gap: 14, paddingBottom: 24 }, hero: { backgroundColor: colors.yellow, borderRadius: 20, padding: 16, gap: 10 },
  title: { color: colors.greenDark, fontWeight: '900', fontSize: 28, lineHeight: 33 }, junk: { color: colors.junk },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, pressed: { opacity: 0.75 },
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 84, padding: 13, gap: 4, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  wide: { flexBasis: '100%', minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { fontSize: 24 }, tileText: { color: colors.brown, fontSize: 17, fontWeight: '700' },
  cardTitle: { color: colors.ink, fontWeight: '800', fontSize: 18 }, body: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  next: { minHeight: 44, justifyContent: 'center' }, link: { color: colors.greenDark, fontWeight: '700', fontSize: 16, textDecorationLine: 'underline' },
});
