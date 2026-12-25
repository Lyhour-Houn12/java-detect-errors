import { useEffect, useState } from 'react';
import { saveAnalysis } from '@/features/history';
import { useAnalysis } from '@/features/problems';
import { readStored, store } from '@/shared/storage.js';

const STARTER = `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello!");
    }
}
`;
const NOT_SAVED = { code: null, name: '' };

/** The code the student is working on, what is wrong with it, and what it was last saved as. */
export function useDraft() {
  const [code, setCode] = useState(() => readStored('draft', STARTER));
  const [session, setSession] = useState(0); // Changes when other code is opened.
  const [saved, setSaved] = useState(NOT_SAVED);
  const [analysis, setGoal] = useAnalysis(code, session);

  useEffect(() => store('draft', code), [code]);

  function open(newCode, savedAs = NOT_SAVED) {
    setCode(newCode);
    setSaved(savedAs);
    setSession((number) => number + 1);
  }

  /** Opens other code. Returns a way back when that replaced something the student wrote. */
  function replace(newCode) {
    open(newCode);
    const isOwn = ![STARTER, newCode, ''].includes(code);
    return isOwn ? () => open(code, saved) : null;
  }

  async function save(name) {
    await saveAnalysis(code, name);
    setSaved({ code, name });
  }

  return {
    code,
    edit: setCode,
    analysis,
    setGoal,
    isEmpty: !code.trim(),
    isSaved: saved.code === code,
    savedName: saved.name,
    save,
    open,
    replace,
    startNew: () => open(STARTER),
    reopen: ({ code: savedCode, name }) => open(savedCode, { code: savedCode, name }),
  };
}
