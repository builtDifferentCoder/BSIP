import { forwardRef, type ComponentPropsWithoutRef } from 'react';

export function buttonClass(tone: 'primary' | 'gold' = 'primary') {
  return `btn btn-${tone}`;
}

type ButtonProps = ComponentPropsWithoutRef<'button'> & { tone?: 'primary' | 'gold' };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { tone, type = 'button', className, ...props }, ref,
) {
  return <button {...props} ref={ref} type={type} className={[buttonClass(tone), className].filter(Boolean).join(' ')} />;
});
