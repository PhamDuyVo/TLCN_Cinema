import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import CustomerSelect from './CustomerSelect';

afterEach(cleanup);

describe('CustomerSelect', () => {
  it('selects an option with the keyboard and closes with Escape', () => {
    const onChange = vi.fn();
    render(<CustomerSelect id="cinema" label="Cụm rạp" value="1" onChange={onChange}
      options={[{ value: '1', label: 'Rạp một' }, { value: '2', label: 'Rạp hai' }]} />);
    const button = document.querySelector('button[role="combobox"]');
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(button, { key: 'ArrowDown' });
    fireEvent.keyDown(button, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('2');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });
});
