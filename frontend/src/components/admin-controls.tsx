'use client';

import {
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    useSyncExternalStore,
    type KeyboardEvent,
    type ReactNode,
} from 'react';
import Image from 'next/image';
import { createPortal } from 'react-dom';
import { Car, Check, ChevronDown } from 'lucide-react';
import VehicleBrandLogo from './vehicles/VehicleBrandLogo';
import styles from './admin-controls.module.css';

// ==========================================================
// ACCESSIBLE PORTAL SELECT
// ==========================================================

export interface AdminSelectOption {
    value: string;
    label: string;
    subtitle?: string;
    badge?: string;
    badgeTone?: 'neutral' | 'gold' | 'warning' | 'danger' | 'success';
    imageUrl?: string | null;
    brandLogoUrl?: string | null;
    brandName?: string | null;
    disabled?: boolean;
}

interface AdminSelectProps {
    id?: string;
    ariaLabel?: string;
    value: string;
    options: AdminSelectOption[];
    onChange: (nextValue: string) => void;
    placeholder?: string;
    disabled?: boolean;
    triggerSize?: 'toolbar' | 'field';
    emptyMessage?: string;
    className?: string;
}

interface MenuPosition {
    top: number;
    left: number;
    width: number;
    maxHeight: number;
}

function getBadgeToneClass(tone?: AdminSelectOption['badgeTone']): string {
    switch (tone) {
        case 'gold':
            return styles.badgeGold;
        case 'warning':
            return styles.badgeWarning;
        case 'danger':
            return styles.badgeDanger;
        case 'success':
            return styles.badgeSuccess;
        default:
            return styles.badgeNeutral;
    }
}

const subscribeNoop = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export function AdminSelect({
    id,
    ariaLabel,
    value,
    options,
    onChange,
    placeholder = 'Select an option...',
    disabled = false,
    triggerSize = 'field',
    emptyMessage = 'No available options',
    className,
}: AdminSelectProps) {
    const generatedId = useId();
    const listboxId = `${generatedId}-listbox`;
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const menuRef = useRef<HTMLUListElement | null>(null);
    const typeaheadRef = useRef('');
    const typeaheadTimerRef = useRef<number | null>(null);

    const [open, setOpen] = useState(false);
    const mounted = useSyncExternalStore(subscribeNoop, getClientSnapshot, getServerSnapshot);
    const [menuPosition, setMenuPosition] = useState<MenuPosition>({
        top: 0,
        left: 0,
        width: 240,
        maxHeight: 280,
    });
    const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
    const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});

    const selectedOption = options.find((opt) => opt.value === value) ?? null;

    const findFirstEnabledIndex = useCallback((): number => {
        return options.findIndex((opt) => !opt.disabled);
    }, [options]);

    const findLastEnabledIndex = useCallback((): number => {
        for (let i = options.length - 1; i >= 0; i -= 1) {
            if (!options[i]?.disabled) {
                return i;
            }
        }
        return -1;
    }, [options]);

    const findNextEnabledIndex = useCallback(
        (startIndex: number, step: 1 | -1): number => {
            if (options.length === 0) return -1;
            let idx = startIndex;
            for (let attempts = 0; attempts < options.length; attempts += 1) {
                idx = (idx + step + options.length) % options.length;
                if (!options[idx]?.disabled) {
                    return idx;
                }
            }
            return -1;
        },
        [options],
    );

    const updateMenuPosition = useCallback(() => {
        const trigger = triggerRef.current;
        if (!trigger) return;

        const rect = trigger.getBoundingClientRect();
        const viewportHeight = window.innerHeight;
        const viewportWidth = window.innerWidth;
        const gap = 6;
        const paddingEdge = 12;

        const spaceBelow = viewportHeight - rect.bottom - paddingEdge;
        const spaceAbove = rect.top - paddingEdge;
        const preferredHeight = Math.min(310, Math.max(120, options.length * 46 + 14));

        const openAbove = spaceBelow < 210 && spaceAbove > spaceBelow;
        const maxHeight = Math.max(
            130,
            Math.min(310, openAbove ? spaceAbove - gap : spaceBelow - gap),
        );

        const actualHeight = Math.min(preferredHeight, maxHeight);
        const top = openAbove
            ? Math.max(paddingEdge, rect.top - actualHeight - gap)
            : Math.min(viewportHeight - paddingEdge - actualHeight, rect.bottom + gap);

        const minMenuWidth = Math.max(rect.width, 220);
        const maxAllowedWidth = viewportWidth - paddingEdge * 2;
        const width = Math.min(minMenuWidth, maxAllowedWidth);
        const left = Math.max(
            paddingEdge,
            Math.min(rect.left, viewportWidth - paddingEdge - width),
        );

        setMenuPosition({
            top,
            left,
            width,
            maxHeight,
        });
    }, [options.length]);

    const openMenu = useCallback(() => {
        if (disabled) return;
        const selectedIdx = options.findIndex((opt) => opt.value === value && !opt.disabled);
        setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : findFirstEnabledIndex());
        setOpen(true);
    }, [disabled, options, value, findFirstEnabledIndex]);

    const closeMenu = useCallback((restoreFocus = false) => {
        setOpen(false);
        if (restoreFocus) {
            requestAnimationFrame(() => {
                triggerRef.current?.focus();
            });
        }
    }, []);

    useLayoutEffect(() => {
        if (!open) return;
        updateMenuPosition();

        const handleReposition = (event?: Event) => {
            if (
                event &&
                event.target instanceof Node &&
                menuRef.current?.contains(event.target)
            ) {
                return;
            }
            updateMenuPosition();
        };
        window.addEventListener('resize', handleReposition);
        window.addEventListener('scroll', handleReposition, true);
        return () => {
            window.removeEventListener('resize', handleReposition);
            window.removeEventListener('scroll', handleReposition, true);
        };
    }, [open, updateMenuPosition]);

    useEffect(() => {
        if (!open) return;

        const handleOutside = (event: Event) => {
            const target = event.target as Node | null;
            if (
                target &&
                !triggerRef.current?.contains(target) &&
                !menuRef.current?.contains(target)
            ) {
                setOpen(false);
            }
        };

        const handleEscape = (event: globalThis.KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                closeMenu(true);
            }
        };

        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('touchstart', handleOutside);
        document.addEventListener('focusin', handleOutside);
        document.addEventListener('keydown', handleEscape, true);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('touchstart', handleOutside);
            document.removeEventListener('focusin', handleOutside);
            document.removeEventListener('keydown', handleEscape, true);
        };
    }, [open, closeMenu]);

    useEffect(() => {
        if (!open || highlightedIndex < 0) return;
        const listEl = menuRef.current;
        const optionEl = listEl?.children.item(highlightedIndex) as HTMLElement | null;
        if (optionEl) {
            optionEl.scrollIntoView({ block: 'nearest' });
        }
    }, [open, highlightedIndex]);

    const selectIndex = useCallback(
        (index: number) => {
            const target = options[index];
            if (!target || target.disabled) return;
            onChange(target.value);
            closeMenu(true);
        },
        [options, onChange, closeMenu],
    );

    const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
        if (disabled) return;

        if (!open) {
            if (
                event.key === 'Enter' ||
                event.key === ' ' ||
                event.key === 'ArrowDown' ||
                event.key === 'ArrowUp'
            ) {
                event.preventDefault();
                openMenu();
            }
            return;
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closeMenu(true);
            return;
        }

        if (event.key === 'Tab') {
            setOpen(false);
            return;
        }

        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setHighlightedIndex((prev) =>
                prev < 0 ? findFirstEnabledIndex() : findNextEnabledIndex(prev, 1),
            );
            return;
        }

        if (event.key === 'ArrowUp') {
            event.preventDefault();
            setHighlightedIndex((prev) =>
                prev < 0 ? findLastEnabledIndex() : findNextEnabledIndex(prev, -1),
            );
            return;
        }

        if (event.key === 'Home') {
            event.preventDefault();
            setHighlightedIndex(findFirstEnabledIndex());
            return;
        }

        if (event.key === 'End') {
            event.preventDefault();
            setHighlightedIndex(findLastEnabledIndex());
            return;
        }

        if (event.key === 'Enter' || (event.key === ' ' && !typeaheadRef.current)) {
            event.preventDefault();
            if (highlightedIndex >= 0) {
                selectIndex(highlightedIndex);
            } else {
                closeMenu(true);
            }
            return;
        }

        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault();
            const nextQuery = `${typeaheadRef.current}${event.key.toLowerCase()}`;
            typeaheadRef.current = nextQuery;
            if (typeaheadTimerRef.current !== null) {
                window.clearTimeout(typeaheadTimerRef.current);
            }
            typeaheadTimerRef.current = window.setTimeout(() => {
                typeaheadRef.current = '';
            }, 650);

            const isSingleChar = nextQuery.length === 1;
            const start = isSingleChar && highlightedIndex >= 0 ? highlightedIndex + 1 : 0;
            for (let offset = 0; offset < options.length; offset += 1) {
                const candidateIdx = (start + offset) % options.length;
                const candidate = options[candidateIdx];
                if (
                    candidate &&
                    !candidate.disabled &&
                    candidate.label.toLowerCase().startsWith(nextQuery)
                ) {
                    setHighlightedIndex(candidateIdx);
                    return;
                }
            }
        }
    };

    const triggerClasses = [
        styles.selectTrigger,
        triggerSize === 'toolbar' ? styles.selectTriggerToolbar : '',
        open ? styles.selectTriggerOpen : '',
        className ?? '',
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <div className={styles.selectRoot}>
            <button
                ref={triggerRef}
                id={id}
                type="button"
                role="combobox"
                aria-label={ariaLabel}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={open ? listboxId : undefined}
                aria-activedescendant={
                    open && highlightedIndex >= 0
                        ? `${listboxId}-opt-${highlightedIndex}`
                        : undefined
                }
                disabled={disabled}
                className={triggerClasses}
                onClick={() => (open ? closeMenu(false) : openMenu())}
                onKeyDown={handleKeyDown}
            >
                <span className={styles.selectValueWrap}>
                    {selectedOption ? (
                        <>
                            {(selectedOption.brandLogoUrl ||
                                (selectedOption.brandLogoUrl === null && selectedOption.brandName)) ? (
                                <VehicleBrandLogo
                                    brandName={selectedOption.brandName}
                                    logoUrl={selectedOption.brandLogoUrl}
                                    size="xs"
                                    labelMode="badge-only"
                                />
                            ) : null}
                            <span className={styles.selectValueText}>
                                {selectedOption.label}
                            </span>
                        </>
                    ) : (
                        <span className={styles.selectPlaceholder}>
                            {placeholder}
                        </span>
                    )}
                </span>

                <span
                    className={`${styles.selectChevron} ${open ? styles.selectChevronOpen : ''}`}
                    aria-hidden="true"
                >
                    <ChevronDown size={16} strokeWidth={2.1} />
                </span>
            </button>

            {open &&
                mounted &&
                createPortal(
                    <ul
                        ref={menuRef}
                        id={listboxId}
                        role="listbox"
                        aria-label={ariaLabel ?? placeholder}
                        data-admin-portal="true"
                        className={styles.selectMenu}
                        style={{
                            top: `${menuPosition.top}px`,
                            left: `${menuPosition.left}px`,
                            width: `${menuPosition.width}px`,
                            maxHeight: `${menuPosition.maxHeight}px`,
                            fontFamily: 'var(--admin-font-ui, var(--font-manrope), sans-serif)',
                        }}
                    >
                        {options.length === 0 ? (
                            <li className={styles.selectEmpty}>{emptyMessage}</li>
                        ) : (
                            options.map((opt, index) => {
                                const isSelected = opt.value === value;
                                const isHighlighted = index === highlightedIndex;
                                const optionClasses = [
                                    styles.selectOption,
                                    isHighlighted ? styles.selectOptionHighlighted : '',
                                    isSelected ? styles.selectOptionSelected : '',
                                    opt.disabled ? styles.selectOptionDisabled : '',
                                ]
                                    .filter(Boolean)
                                    .join(' ');

                                return (
                                    <li
                                        key={`${opt.value}-${index}`}
                                        id={`${listboxId}-opt-${index}`}
                                        role="option"
                                        aria-selected={isSelected}
                                        aria-disabled={opt.disabled || undefined}
                                        className={optionClasses}
                                        onMouseEnter={() => {
                                            if (!opt.disabled) setHighlightedIndex(index);
                                        }}
                                        onMouseDown={(event) => {
                                            // Keep button focus steady until selection completes
                                            event.preventDefault();
                                        }}
                                        onClick={() => {
                                            if (!opt.disabled) {
                                                selectIndex(index);
                                            }
                                        }}
                                    >
                                        <span className={styles.optionMain}>
                                            {opt.imageUrl !== undefined ? (
                                                <span className={styles.optionThumb}>
                                                    {opt.imageUrl && !failedThumbs[opt.imageUrl] ? (
                                                        <Image
                                                            src={opt.imageUrl}
                                                            alt=""
                                                            width={40}
                                                            height={24}
                                                            unoptimized
                                                            loading="lazy"
                                                            onError={() =>
                                                                setFailedThumbs((prev) =>
                                                                    prev[opt.imageUrl!]
                                                                        ? prev
                                                                        : {
                                                                              ...prev,
                                                                              [opt.imageUrl!]: true,
                                                                          },
                                                                )
                                                            }
                                                        />
                                                    ) : (
                                                        <Car
                                                            size={14}
                                                            strokeWidth={1.75}
                                                            className={styles.optionThumbFallback}
                                                            aria-hidden="true"
                                                        />
                                                    )}
                                                </span>
                                            ) : null}
                                            {(opt.brandLogoUrl || (opt.brandLogoUrl === null && opt.brandName)) && (
                                                <VehicleBrandLogo
                                                    brandName={opt.brandName}
                                                    logoUrl={opt.brandLogoUrl}
                                                    size="xs"
                                                    labelMode="badge-only"
                                                />
                                            )}
                                            <span className={styles.optionTextWrap}>
                                                <span className={styles.optionLabel}>
                                                    {opt.label}
                                                </span>
                                                {opt.subtitle && (
                                                    <span className={styles.optionSubtitle}>
                                                        {opt.subtitle}
                                                    </span>
                                                )}
                                            </span>
                                        </span>

                                        <span className={styles.optionRight}>
                                            {opt.badge && (
                                                <span
                                                    className={`${styles.optionBadge} ${getBadgeToneClass(opt.badgeTone)}`}
                                                >
                                                    {opt.badge}
                                                </span>
                                            )}
                                            {isSelected && (
                                                <span
                                                    className={styles.optionCheck}
                                                    aria-hidden="true"
                                                >
                                                    <Check size={15} strokeWidth={2.5} />
                                                </span>
                                            )}
                                        </span>
                                    </li>
                                );
                            })
                        )}
                    </ul>,
                    document.body,
                )}
        </div>
    );
}

// ==========================================================
// ACCESSIBLE CUSTOM CHECKBOX ROW
// ==========================================================

interface AdminCheckboxProps {
    id?: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: ReactNode;
    disabled?: boolean;
    tone?: 'default' | 'warning';
    className?: string;
}

export function AdminCheckbox({
    id,
    checked,
    onChange,
    label,
    disabled = false,
    tone = 'default',
    className,
}: AdminCheckboxProps) {
    const generatedId = useId();
    const inputId = id ?? generatedId;

    const rowClasses = [
        styles.choiceRow,
        checked ? styles.choiceRowChecked : '',
        tone === 'warning' ? styles.choiceRowWarning : '',
        disabled ? styles.choiceRowDisabled : '',
        className ?? '',
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <label htmlFor={inputId} className={rowClasses}>
            <input
                id={inputId}
                type="checkbox"
                className={styles.choiceNativeInput}
                checked={checked}
                disabled={disabled}
                onChange={(e) => onChange(e.target.checked)}
            />
            <span className={styles.checkboxBox} aria-hidden="true">
                {checked && <Check size={13} strokeWidth={2.8} />}
            </span>
            <span className={styles.choiceText}>{label}</span>
        </label>
    );
}

// ==========================================================
// ACCESSIBLE CUSTOM RADIO ROW (SHARED PRIMITIVE)
// ==========================================================

interface AdminRadioProps {
    id?: string;
    name: string;
    value: string;
    checked: boolean;
    onChange: (value: string) => void;
    label: ReactNode;
    disabled?: boolean;
    className?: string;
}

export function AdminRadio({
    id,
    name,
    value,
    checked,
    onChange,
    label,
    disabled = false,
    className,
}: AdminRadioProps) {
    const generatedId = useId();
    const inputId = id ?? generatedId;

    const rowClasses = [
        styles.choiceRow,
        checked ? styles.choiceRowChecked : '',
        disabled ? styles.choiceRowDisabled : '',
        className ?? '',
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <label htmlFor={inputId} className={rowClasses}>
            <input
                id={inputId}
                type="radio"
                name={name}
                value={value}
                className={styles.choiceNativeInput}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange(value)}
            />
            <span className={styles.radioCircle} aria-hidden="true">
                <span className={styles.radioDot} />
            </span>
            <span className={styles.choiceText}>{label}</span>
        </label>
    );
}
