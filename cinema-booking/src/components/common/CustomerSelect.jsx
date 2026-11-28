import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { MOTION_EASE } from '../../utils/motionTokens';

/** A compact select for customer booking. Native controls remain available on phones. */
export default function CustomerSelect({ id, label, value, options, onChange, placeholder, disabled }) {
  const listId = useId();
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState(null);
  const selected = options.find(option => String(option.value) === String(value));

  useEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const maxHeight = Math.min(280, Math.max(120, window.innerHeight - 24));
      const below = window.innerHeight - rect.bottom;
      const top = below < Math.min(maxHeight, options.length * 44) && rect.top > below
        ? Math.max(12, rect.top - Math.min(maxHeight, options.length * 44) - 6)
        : rect.bottom + 6;
      setPosition({ top, left: Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8)), width: rect.width, maxHeight });
    };
    const outside = event => {
      if (!buttonRef.current?.contains(event.target) && !listRef.current?.contains(event.target)) setOpen(false);
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      document.removeEventListener('pointerdown', outside);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView?.({ block: 'nearest' });
  }, [active, open]);

  const choose = option => {
    if (!option) return;
    onChange(String(option.value));
    setOpen(false);
    buttonRef.current?.focus();
  };
  const toggle = () => {
    if (!open) setActive(Math.max(0, options.findIndex(option => String(option.value) === String(value))));
    setOpen(!open);
  };
  const onKeyDown = event => {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(Math.max(0, options.findIndex(option => String(option.value) === String(value))));
      } else {
        setActive(current => event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
          : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
      }
    } else if (open && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <>
      <label htmlFor={id} id={id + '-label'} className="block text-[10px] uppercase tracking-wider text-[#b9b0a4] mb-0.5">{label}</label>
      <select id={id} value={value} disabled={disabled} onChange={event => onChange(event.target.value)}
        className="sm:hidden w-full bg-transparent text-sm text-[#F5F3EF] py-1 disabled:text-[#aaa49d]">
        {!selected && <option value="">{placeholder}</option>}
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <button ref={buttonRef} type="button" role="combobox" aria-labelledby={id + '-label'}
        aria-expanded={open} aria-controls={listId} aria-activedescendant={open ? listId + '-' + active : undefined}
        disabled={disabled} onClick={toggle} onKeyDown={onKeyDown}
        className="hidden sm:flex w-full items-center justify-between gap-2 py-1 text-left text-sm text-[#F5F3EF] disabled:text-[#aaa49d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D6A35D]">
        <span className="truncate">{selected?.label || placeholder}</span>
        <ChevronDown aria-hidden="true" className={'h-4 w-4 shrink-0 transition-transform ' + (open ? 'rotate-180' : '')} />
      </button>
      {createPortal(
        <AnimatePresence>
          {open && position && (
            <motion.div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-labelledby={id + '-label'}
              style={{ ...position, transformOrigin: 'top center' }}
              initial={{ opacity: 0, y: -6, scaleY: 0.94 }}
              animate={{ opacity: 1, y: 0, scaleY: 1 }}
              exit={{ opacity: 0, y: -4, scaleY: 0.95 }}
              transition={{ duration: 0.24, ease: MOTION_EASE.standard }}
              className="fixed z-[100] overflow-y-auto rounded-lg border border-[#69615a] bg-[#292a30] p-1 shadow-2xl"
            >
              {options.map((option, index) => (
                <div key={option.value} id={listId + '-' + index} role="option" aria-selected={String(option.value) === String(value)}
                  onPointerMove={() => setActive(index)} onClick={() => choose(option)}
                  className={'flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded px-3 text-sm transition-colors duration-150 ' + (index === active ? 'bg-[#474047] text-white' : 'text-[#f5f0e8]')}>
                  <span>{option.label}</span>{String(option.value) === String(value) && <Check aria-hidden="true" className="h-4 w-4 text-[#D6A35D]" />}
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}
