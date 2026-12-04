import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';

type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  textClassName?: string;
  icon?: ReactNode;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

const container: Record<Variant, string> = {
  primary: 'bg-brand-600',
  secondary: 'bg-slate-200 dark:bg-slate-800',
  ghost: 'border border-slate-200 bg-transparent dark:border-slate-700',
  danger: 'bg-rose-600',
  success: 'bg-emerald-600',
};

const label: Record<Variant, string> = {
  primary: 'text-white',
  secondary: 'text-slate-900 dark:text-slate-100',
  ghost: 'text-slate-700 dark:text-slate-200',
  danger: 'text-white',
  success: 'text-white',
};

const spinnerColor: Record<Variant, string> = {
  primary: '#ffffff',
  secondary: '#208aef',
  ghost: '#208aef',
  danger: '#ffffff',
  success: '#ffffff',
};

export function Button({
  label: text,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  className = '',
  textClassName = '',
  icon,
  accessibilityLabel,
  accessibilityHint,
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? text}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      hitSlop={4}
      className={`min-h-[44px] flex-row items-center justify-center gap-2 rounded-xl px-4 py-3 ${container[variant]} ${
        isDisabled ? 'opacity-50' : ''
      } ${className}`}
      style={({ pressed }) => (pressed && !isDisabled ? { opacity: 0.82 } : undefined)}
    >
      {loading ? <ActivityIndicator size="small" color={spinnerColor[variant]} /> : icon}
      <Text className={`text-center text-sm font-semibold ${label[variant]} ${textClassName}`}>
        {text}
      </Text>
    </Pressable>
  );
}
