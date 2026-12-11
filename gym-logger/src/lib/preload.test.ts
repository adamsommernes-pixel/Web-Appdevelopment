import { describe, expect, it } from 'vitest';
import { pageFor } from './preload';

describe('pageFor', () => {
  it('finner siden en lenke åpner / maps a link to its page', () => {
    expect(pageFor('#/progress')).toBe('progress');
    expect(pageFor('#/progress?vis=hoved')).toBe('progress');
    expect(pageFor('#/exercise/ex-benkpress')).toBe('exercise');
    expect(pageFor('#/routines/new')).toBe('routineEditor');
    expect(pageFor('#/routines/r-1/edit')).toBe('routineEditor');
    expect(pageFor('#/routines/r-1')).toBe('routine');
    expect(pageFor('#/history/w-1')).toBe('workoutDetail');
    expect(pageFor('#/u/ola')).toBe('person');
    expect(pageFor('/settings')).toBe('settings');
  });
  it('sider i hovedfila gir null / pages in the main file give null', () => {
    expect(pageFor('#/')).toBeNull();
    expect(pageFor('#/history')).toBeNull();
    expect(pageFor('#/routines')).toBeNull();
    expect(pageFor('#/profile')).toBeNull();
  });
});
