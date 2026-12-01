'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, ChevronDownIcon } from './Icons';
import styles from './Select.module.css';

export type SelectOption<T extends string = string> = {
  value: T;
  label: string;
  disabled?: boolean;
};

type MenuBox = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUp: boolean;
};

function placeMenu(trigger: HTMLElement): MenuBox {
  const rect = trigger.getBoundingClientRect();
  const gap = 4;
  const below = window.innerHeight - rect.bottom - 12;
  const above = rect.top - 12;
  const openUp = below < 160 && above > below;
  return {
    left: Math.round(rect.left),
    width: Math.round(rect.width),
    maxHeight: Math.max(120, Math.round(Math.min(280, openUp ? above : below))),
    top: openUp ? Math.round(rect.top - gap) : Math.round(rect.bottom + gap),
    openUp,
  };
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  className,
  id,
  'aria-label': ariaLabel,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SelectOption<T>[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  'aria-label'?: string;
}) {
  const listId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<MenuBox | null>(null);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const [active, setActive] = useState(Math.max(0, selectedIndex));
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const updatePlace = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    setBox(placeMenu(trigger));
  };

  useEffect(() => {
    if (!open) return;
    updatePlace();
    const onDoc = (event: MouseEvent) => {
      const node = event.target as Node;
      if (triggerRef.current?.contains(node) || menuRef.current?.contains(node)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', updatePlace);
    window.addEventListener('scroll', updatePlace, true);
    return () => {
      window.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', updatePlace);
      window.removeEventListener('scroll', updatePlace, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const option = menuRef.current?.querySelector(`[data-index="${active}"]`);
    option?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const move = (delta: number) => {
    if (!options.length) return;
    let next = active;
    for (let i = 0; i < options.length; i += 1) {
      next = (next + delta + options.length) % options.length;
      if (!options[next].disabled) {
        setActive(next);
        return;
      }
    }
  };

  const choose = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const menu =
    open && box
      ? createPortal(
          <div
            ref={menuRef}
            id={listId}
            role="listbox"
            className={styles.menu}
            style={{
              position: 'fixed',
              top: box.top,
              left: box.left,
              width: box.width,
              maxHeight: box.maxHeight,
              transform: box.openUp ? 'translateY(-100%)' : undefined,
            }}
          >
            {options.map((option, index) => (
              <button
                key={option.value || `empty-${index}`}
                type="button"
                role="option"
                id={`${listId}-${index}`}
                data-index={index}
                data-active={active === index || undefined}
                aria-selected={option.value === value}
                disabled={option.disabled}
                className={styles.option}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(index)}
              >
                <span className={styles.optionLabel}>{option.label}</span>
                {option.value === value ? <CheckIcon className={styles.check} size={14} /> : null}
              </button>
            ))}
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        className={[styles.trigger, className].filter(Boolean).join(' ')}
        data-open={open || undefined}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={() => {
          if (open) {
            setOpen(false);
            return;
          }
          setActive(Math.max(0, selectedIndex));
          if (triggerRef.current) setBox(placeMenu(triggerRef.current));
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!open) {
              setActive(Math.max(0, selectedIndex));
              if (triggerRef.current) setBox(placeMenu(triggerRef.current));
              setOpen(true);
              return;
            }
            move(1);
          }
          if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) {
              setActive(Math.max(0, selectedIndex));
              if (triggerRef.current) setBox(placeMenu(triggerRef.current));
              setOpen(true);
              return;
            }
            move(-1);
          }
          if (open && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            choose(active);
          }
        }}
      >
        <span className={`${styles.value} ${selected ? '' : styles.placeholder}`}>{selected?.label ?? placeholder ?? 'Choose…'}</span>
        <ChevronDownIcon className={styles.chevron} size={16} />
      </button>
      {menu}
    </>
  );
}
