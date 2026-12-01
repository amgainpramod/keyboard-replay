import React from 'react';
import { createRoot } from 'react-dom/client';
import * as Dialog from '@radix-ui/react-dialog';
import * as Select from 'select-under-test';

function App() {
  return (
    <Dialog.Root>
      <Dialog.Trigger>Preferences</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay />
        <Dialog.Content style={{ background: 'white' }}>
          <Dialog.Title>Preferences</Dialog.Title>
          <Dialog.Description>Choose a fruit.</Dialog.Description>
          <Select.Root defaultValue="apple">
            <Select.Trigger aria-label="Fruit"><Select.Value /></Select.Trigger>
            <Select.Portal>
              <Select.Content position="popper" style={{ background: 'white' }}>
                <Select.Viewport>
                  <Select.Item value="apple"><Select.ItemText>Apple</Select.ItemText></Select.Item>
                  <Select.Item value="banana"><Select.ItemText>Banana</Select.ItemText></Select.Item>
                  <Select.Item value="cherry"><Select.ItemText>Cherry</Select.ItemText></Select.Item>
                </Select.Viewport>
              </Select.Content>
            </Select.Portal>
          </Select.Root>
          <Dialog.Close>Close</Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

createRoot(document.getElementById('root')).render(<App />);
