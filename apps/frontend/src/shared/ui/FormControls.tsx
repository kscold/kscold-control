import { forwardRef, type ComponentPropsWithoutRef } from 'react';
import { ChevronDown } from 'lucide-react';

type InputProps = ComponentPropsWithoutRef<'input'>;

export const TextInput = forwardRef<HTMLInputElement, InputProps>(
  function TextInput({ className = '', ...props }, ref) {
    return (
      <input ref={ref} className={`form-control ${className}`} {...props} />
    );
  },
);

export const TextArea = forwardRef<
  HTMLTextAreaElement,
  ComponentPropsWithoutRef<'textarea'>
>(function TextArea({ className = '', ...props }, ref) {
  return (
    <textarea ref={ref} className={`form-control ${className}`} {...props} />
  );
});

export const SelectField = forwardRef<
  HTMLSelectElement,
  ComponentPropsWithoutRef<'select'>
>(function SelectField({ className = '', ...props }, ref) {
  return (
    <span className={`form-select ${className}`}>
      <select ref={ref} className="form-control" {...props} />
      {!props.multiple && (!props.size || props.size === 1) && (
        <ChevronDown aria-hidden="true" size={16} />
      )}
    </span>
  );
});

type ChoiceProps = Omit<InputProps, 'type'> & { type?: 'checkbox' | 'radio' };
export const ChoiceInput = forwardRef<HTMLInputElement, ChoiceProps>(
  function ChoiceInput({ type = 'checkbox', className = '', ...props }, ref) {
    return (
      <input
        ref={ref}
        type={type}
        className={`form-choice ${className}`}
        {...props}
      />
    );
  },
);
