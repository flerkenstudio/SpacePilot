import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Select } from './Select';

describe('Select', () => {
  const options = [
    { value: 'option1', label: 'Option 1' },
    { value: 'option2', label: 'Option 2' },
    { value: 'option3', label: 'Option 3' },
  ];

  it('renders correctly with label', () => {
    render(<Select label="Choose option" options={options} />);
    expect(screen.getByLabelText('Choose option')).toBeInTheDocument();
  });

  it('renders options correctly', () => {
    render(<Select label="Choose option" options={options} />);
    const select = screen.getByLabelText('Choose option');
    expect(select).toBeInTheDocument();
    expect(screen.getByText('Option 1')).toBeInTheDocument();
    expect(screen.getByText('Option 2')).toBeInTheDocument();
    expect(screen.getByText('Option 3')).toBeInTheDocument();
  });

  it('shows placeholder when provided', () => {
    render(<Select label="Choose option" options={options} placeholder="Select an option" />);
    const select = screen.getByLabelText('Choose option');
    expect(select).toHaveValue('');
    expect(screen.getByText('Select an option')).toBeInTheDocument();
  });

  it('handles value changes', () => {
    const handleChange = vi.fn();
    render(<Select label="Choose option" options={options} onChange={handleChange} />);
    fireEvent.change(screen.getByLabelText('Choose option'), { target: { value: 'option2' } });
    expect(handleChange).toHaveBeenCalledTimes(1);
  });

  it('shows error styles when error is provided', () => {
    render(<Select label="Choose option" options={options} error="Please select an option" />);
    const select = screen.getByLabelText('Choose option');
    expect(select).toHaveClass('border-red-500');
    expect(screen.getByText('Please select an option')).toBeInTheDocument();
  });

  it('shows hint when provided and no error', () => {
    render(<Select label="Choose option" options={options} hint="Select one" />);
    expect(screen.getByText('Select one')).toBeInTheDocument();
  });

  it('does not show hint when error is present', () => {
    render(<Select label="Choose option" options={options} error="Error" hint="Hint" />);
    expect(screen.getByText('Error')).toBeInTheDocument();
    expect(screen.queryByText('Hint')).not.toBeInTheDocument();
  });

  it('applies correct classes for styling', () => {
    render(<Select label="Choose option" options={options} />);
    const select = screen.getByLabelText('Choose option');
    expect(select).toHaveClass('w-full');
    expect(select).toHaveClass('rounded-lg');
    expect(select).toHaveClass('border');
    expect(select).toHaveClass('focus:ring-2');
    expect(select).toHaveClass('focus:ring-primary-500');
    expect(select).toHaveClass('focus:border-transparent');
    expect(select).toHaveClass('appearance-none');
  });

  it('handles disabled state', () => {
    render(<Select label="Choose option" options={options} disabled />);
    const select = screen.getByLabelText('Choose option');
    expect(select).toBeDisabled();
    expect(select).toHaveClass('opacity-50');
  });

  it('renders options with correct values', () => {
    render(<Select label="Choose option" options={options} />);
    const select = screen.getByLabelText('Choose option');
    const options_elements = select.querySelectorAll('option');
    expect(options_elements).toHaveLength(4); // 1 placeholder + 3 options
    expect(options_elements[1]).toHaveValue('option1');
    expect(options_elements[2]).toHaveValue('option2');
    expect(options_elements[3]).toHaveValue('option3');
  });

  it('handles required attribute', () => {
    render(<Select label="Choose option" options={options} required />);
    expect(screen.getByLabelText('Choose option')).toBeRequired();
  });

  it('applies custom className', () => {
    render(<Select label="Choose option" options={options} className="custom-class" />);
    const select = screen.getByLabelText('Choose option');
    expect(select).toHaveClass('custom-class');
  });
});