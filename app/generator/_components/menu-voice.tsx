'use client';

import { VoiceCommand } from '@/components/voice-command';
import toast from 'react-hot-toast';
import { addToShoppingList } from '@/lib/shopping-add';

export function MenuVoice() {
  return <div className="rounded-2xl border border-[#dde5df] bg-white p-4">
    <VoiceCommand context={{ screen: 'menu' }} example="Add eggs to my shopping list" onCommand={(command) => {
      if (command.type !== 'add-new') return null;
      addToShoppingList(command.items).then(
        (list) => toast.success(`Added ${command.items.join(', ')} to ${list.name}.`),
        (error: Error) => toast.error(error.message),
      );
      return `Adding ${command.items.join(', ')}…`;
    }} />
  </div>;
}
