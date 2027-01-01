'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { startVoiceRecording, transcribeRecording, type VoiceRecorderSession } from '@/lib/browser-voice-recorder';
import { parseVoiceCommand, type VoiceCommand as Command, type VoiceContext, type VoiceDestination } from '@/shared/voice-commands';

const paths: Record<VoiceDestination, string> = {
  menu: '/generator', scan: '/generator', recipes: '/recipes', plans: '/meal-planner', shopping: '/shopping-lists', account: '/account',
};

/** onCommand returns what happened, or null when this page cannot do it. */
export function VoiceCommand({ context, example, disabled, onCommand }: {
  context: VoiceContext; example: string; disabled?: boolean; onCommand: (command: Command) => string | null;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording' | 'sending'>('idle');
  const [reply, setReply] = useState('');
  const sessionRef = useRef<VoiceRecorderSession | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // The words can arrive after the page changed, so always use the latest props.
  const latest = useRef({ context, onCommand });
  useEffect(() => { latest.current = { context, onCommand }; });
  useEffect(() => () => { sessionRef.current?.cancel(); sessionRef.current = null; abortRef.current?.abort(); }, []);

  const run = (heard: string) => {
    if (!heard.trim()) { setReply('I did not hear anything. Please try again.'); return; }
    const { context: now, onCommand: act } = latest.current;
    const command = parseVoiceCommand(heard, now);
    if (command.type === 'go') { setReply(''); router.push(paths[command.to]); return; }
    if (command.type === 'ambiguous') { setReply(`I heard “${heard}”. Which one: ${command.matches.map((index) => now.items?.[index]).join(', or ')}? Say more of its name.`); return; }
    const result = command.type === 'unknown' ? null : act(command);
    setReply(result ?? `I heard “${heard}”. Nothing was changed. Try “${example}”.`);
  };

  const press = () => {
    if (phase === 'recording') { sessionRef.current?.stop(); return; }
    if (phase === 'starting') { sessionRef.current?.cancel(); sessionRef.current = null; setPhase('idle'); return; }
    if (phase === 'sending') return;
    setReply('');
    setPhase('starting');
    const session = startVoiceRecording({
      onStart: () => { if (sessionRef.current === session) setPhase('recording'); },
      onError: (error) => {
        if (sessionRef.current !== session) return;
        sessionRef.current = null; setPhase('idle');
        setReply(error.message.replace(/,? (?:or|Please) type your ingredients(?: instead)?\.?/i, '.').replace(/\.\.$/, '.'));
      },
      onComplete: (recording) => {
        if (sessionRef.current !== session) return;
        sessionRef.current = null; setPhase('sending');
        const controller = new AbortController();
        abortRef.current = controller;
        transcribeRecording(recording, { signal: controller.signal })
          .then((text) => { if (!controller.signal.aborted) run(text); })
          .catch((error: Error) => { if (!controller.signal.aborted) setReply(error.message || 'I could not hear that. Please try again.'); })
          .finally(() => { if (!controller.signal.aborted) setPhase('idle'); });
      },
    }, { maxDurationMs: 15_000 });
    sessionRef.current = session;
  };

  const label = phase === 'recording' ? '■ Done talking' : phase === 'starting' ? 'Allow the microphone… (tap to cancel)' : phase === 'sending' ? 'Working it out…' : '🎤 Tell me what to do';
  return <div className="space-y-1.5" data-voice-command>
    <button type="button" onClick={press} disabled={disabled || phase === 'sending'} aria-pressed={phase === 'recording'}
      className={`min-h-[48px] w-full rounded-xl border-2 border-emerald-700 px-4 text-lg font-bold disabled:opacity-60 ${phase === 'recording' ? 'bg-emerald-700 text-white' : 'bg-white text-emerald-700 hover:bg-emerald-50'}`}>
      {label}
    </button>
    <p aria-live="polite" className="text-sm text-gray-700">{reply || `Try “${example}”.`}</p>
  </div>;
}
