import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { VoiceInput } from '@/components/voice-input';
import { colors } from '@/theme';
import { parseVoiceCommand, type VoiceCommand as Command, type VoiceContext, type VoiceDestination } from '../../../shared/voice-commands';

const paths: Record<VoiceDestination, '/(tabs)' | '/(tabs)/library' | '/(tabs)/plans' | '/(tabs)/shopping' | '/(tabs)/account' | '/(tabs)/scan'> = {
  menu: '/(tabs)', recipes: '/(tabs)/library', plans: '/(tabs)/plans', shopping: '/(tabs)/shopping', account: '/(tabs)/account', scan: '/(tabs)/scan',
};
const ignoreBusy = () => {};

// onCommand returns what happened, or null when this screen cannot do it.
export function VoiceCommand({ context, example, disabled, onBusyChange, onCommand }: {
  context: VoiceContext; example: string; disabled?: boolean; onBusyChange?(busy: boolean): void; onCommand(command: Command): string | null;
}) {
  const router = useRouter();
  const [reply, setReply] = useState('');
  // The recording can finish after the screen changed, so use the latest props.
  const latest = useRef({ context, onCommand });
  useEffect(() => { latest.current = { context, onCommand }; });
  const run = (heard: string) => {
    const command = parseVoiceCommand(heard, latest.current.context);
    if (command.type === 'go') { setReply(''); router.push(paths[command.to]); return; }
    if (command.type === 'ambiguous') { setReply(`I heard “${heard}”. Which one: ${command.matches.map(index => latest.current.context.items?.[index]).join(', or ')}? Say more of its name.`); return; }
    const result = command.type === 'unknown' ? null : latest.current.onCommand(command);
    setReply(result ?? `I heard “${heard}”. Nothing was changed. Try “${example}”.`);
  };
  return <View style={styles.box}>
    <VoiceInput label="🎤 Tell me what to do" command disabled={disabled} onBusyChange={onBusyChange ?? ignoreBusy} onTranscript={run} />
    <Text accessibilityLiveRegion="polite" style={styles.text}>{reply || `Try “${example}”.`}</Text>
  </View>;
}
const styles = StyleSheet.create({ box: { gap: 6 }, text: { color: colors.muted, fontSize: 14, lineHeight: 20 } });
