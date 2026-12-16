import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Input, Textarea } from './Input';

describe('Input', () => {
  it('renders correctly with label', () => {
    render(<Input label="Email" placeholder="Enter email" />);
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter email')).toBeInTheDocument();
  });

  it('renders without label when not provided', () => {
    render(<Input placeholder="No label" />);
    expect(screen.getByPlaceholderText('No label')).toBeInTheDocument();
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
  });

  it('applies error styles when error is provided', () => {
    render(<Input label="Email" error="Invalid email" />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveClass('border-red-500');
    expect(screen.getByText('Invalid email')).toBeInTheDocument();
  });

  it('shows hint when provided and no error', () => {
    render(<Input label="Email" hint="Enter your email" />);
    expect(screen.getByText('Enter your email')).toBeInTheDocument();
  });

  it('does not show hint when error is present', () => {
    render(<Input label="Email" error="Error" hint="Hint" />);
    expect(screen.getByText('Error')).toBeInTheDocument();
    expect(screen.queryByText('Hint')).not.toBeInTheDocument();
  });

  it('handles value changes', () => {
    const handleChange = vi.fn();
    render(<Input label="Email" onChange={handleChange} />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'test@example.com' } });
    expect(handleChange).toHaveBeenCalled();
  });

  it('sets value correctly', () => {
    render(<Input label="Email" value="test@example.com" readOnly />);
    expect(screen.getByLabelText('Email')).toHaveValue('test@example.com');
  });

  it('applies disabled styles correctly', () => {
    render(<Input label="Email" disabled />);
    const input = screen.getByLabelText('Email');
    expect(input).toBeDisabled();
    expect(input).toHaveClass('opacity-50');
  });

  it('applies correct classes for styling', () => {
    render(<Input label="Email" />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveClass('w-full');
    expect(input).toHaveClass('rounded-lg');
    expect(input).toHaveClass('border');
    expect(input).toHaveClass('focus:ring-2');
    expect(input).toHaveClass('focus:ring-primary-500');
    expect(input).toHaveClass('focus:border-transparent');
  });

  it('handles different input types', () => {
    render(<Input label="Password" type="password" />);
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');

    render(<Input label="Number" type="number" />);
    expect(screen.getByLabelText('Number')).toHaveAttribute('type', 'number');
  });
});

describe('Textarea', () => {
  it('renders correctly with label', () => {
    render(<Textarea label="Description" placeholder="Enter description" />);
    expect(screen.getByLabelText('Description')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter description')).toBeInTheDocument();
  });

  it('applies error styles when error is provided', () => {
    render(<Textarea label="Description" error="Too short" />);
    const textarea = screen.getByLabelText('Description');
    expect(textarea).toHaveClass('border-red-500');
    expect(screen.getByText('Too short')).toBeInTheDocument();
  });

  it('shows hint when provided and no error', () => {
    render(<Textarea label="Description" hint="Max 500 characters" />);
    expect(screen.getByText('Max 500 characters')).toBeInTheDocument();
  });

  it('handles value changes', () => {
    const handleChange = vi.fn();
    render(<Textarea label="Description" onChange={handleChange} />);
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Test description' } });
    expect(handleChange).toHaveBeenCalledTimes(1);
  });

  it('applies correct classes for styling', () => {
    render(<Textarea label="Description" />);
    const textarea = screen.getByLabelText('Description');
    expect(textarea).toHaveClass('w-full');
    expect(textarea).toHaveClass('rounded-lg');
    expect(textarea).toHaveClass('border');
    expect(textarea).toHaveClass('focus:ring-2');
    expect(textarea).toHaveClass('focus:ring-primary-500');
    expect(textarea).toHaveClass('focus:border-transparent');
    expect(textarea).toHaveClass('resize-y');
  });

  it('handles disabled state', () => {
    render(<Textarea label="Description" disabled />);
    const textarea = screen.getByLabelText('Description');
    expect(textarea).toBeDisabled();
    expect(textarea).toHaveClass('opacity-50');
  });

  it('handles required attribute', () => {
    render(<Textarea label="Description" required />);
    expect(screen.getByLabelText('Description')).toBeRequired();
  });
});