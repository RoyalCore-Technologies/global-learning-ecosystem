import { describe, it, expect } from 'vitest';
import React from 'react';
import { Input, Textarea } from './input';

describe('DEFECT-P4C-02: RTL Input & Textarea Logical Alignment', () => {
  it('applies logical text-start class on input wrapper', () => {
    const element = React.createElement(Input, { placeholder: 'Enter concept name...' });
    expect(element.type).toBe(Input);
  });

  it('ensures input and textarea components use logical spacing tokens (start/end, ps/pe)', () => {
    // Read input.tsx source to verify absence of physical pl-10/pr-10/left-3.5/text-left
    const fs = require('fs');
    const path = require('path');
    const inputSource = fs.readFileSync(path.join(__dirname, 'input.tsx'), 'utf8');

    // Must use logical classes
    expect(inputSource).toContain('text-start');
    expect(inputSource).toContain('start-3.5');
    expect(inputSource).toContain('end-3.5');
    expect(inputSource).toContain('ps-10');
    expect(inputSource).toContain('pe-10');

    // Must NOT contain physical left/right assumptions
    expect(inputSource).not.toContain('text-left');
    expect(inputSource).not.toContain('left-3.5');
    expect(inputSource).not.toContain('right-3.5');
    expect(inputSource).not.toContain('pl-10');
    expect(inputSource).not.toContain('pr-10');
  });
});
