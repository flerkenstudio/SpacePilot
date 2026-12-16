import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Progress } from './Progress';

describe('Progress', () => {
  it('renders correctly with value', () => {
    render(<Progress value={50} max={100} />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('calculates percentage correctly', () => {
    render(<Progress value={50} max={100} />);
    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '50');
    expect(progressBar).toHaveAttribute('aria-valuemin', '0');
    expect(progressBar).toHaveAttribute('aria-valuemax', '100');
  });

  it('clamps value at 0', () => {
    render(<Progress value={-10} max={100} />);
    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '0');
  });

  it('clamps value at max', () => {
    render(<Progress value={150} max={100} />);
    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '100');
  });

  it('applies default variant correctly', () => {
    render(<Progress value={50} max={100} />);
    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveClass('bg-primary-600');
  });

  it('applies success variant correctly', () => {
    render(<Progress value={50} max={100} variant="success" />);
    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveClass('bg-green-600');
  });

  it('applies warning variant correctly', () => {
    render(<Progress value={50} max={100} variant="warning" />);
    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveClass('bg-yellow-500');
  });

  it('applies error variant correctly', () => {
    render(<Progress value={50} max={100} variant="error" />);
    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveClass('bg-red-600');
  });

  it('applies small size correctly', () => {
    render(<Progress value={50} max={100} size="sm" />);
    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveClass('h-1');
    expect(screen.getByRole('progressbar').parentElement).toHaveClass('h-1');
  });

  it('applies medium size correctly', () => {
    render(<Progress value={50} max={100} size="md" />);
    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveClass('h-2');
    expect(screen.getByRole('progressbar').parentElement).toHaveClass('h-2');
  });

  it('applies large size correctly', () => {
    render(<Progress value={50} max={100} size="lg" />);
    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveClass('h-3');
    expect(screen.getByRole('progressbar').parentElement).toHaveClass('h-3');
  });

  it('shows label when showLabel is true', () => {
    render(<Progress value={50} max={100} showLabel />);
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('50/100')).toBeInTheDocument();
  });

  it('shows custom label when provided as children', () => {
    render(<Progress value={50} max={100} showLabel>Custom Label</Progress>);
    expect(screen.getByText('Custom Label')).toBeInTheDocument();
  });

  it('applies correct track size for each size variant', () => {
    const { rerender } = render(<Progress value={50} max={100} size="sm" />);
    expect(screen.getByRole('progressbar').parentElement).toHaveClass('h-1');

    rerender(<Progress value={50} max={100} size="md" />);
    expect(screen.getByRole('progressbar').parentElement).toHaveClass('h-2');

    rerender(<Progress value={50} max={100} size="lg" />);
    expect(screen.getByRole('progressbar').parentElement).toHaveClass('h-3');
  });

  it('applies correct ARIA attributes', () => {
    render(<Progress value={75} max={100} />);
    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('role', 'progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '75');
    expect(progressBar).toHaveAttribute('aria-valuemin', '0');
    expect(progressBar).toHaveAttribute('aria-valuemax', '100');
  });

  it('applies custom className', () => {
    render(<Progress value={50} max={100} className="custom-class" />);
    expect(screen.getByRole('progressbar').parentElement).toHaveClass('custom-class');
  });

  it('applies transition animation', () => {
    render(<Progress value={50} max={100} />);
    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveClass('transition-all');
    expect(progressBar).toHaveClass('duration-300');
    expect(progressBar).toHaveClass('ease-out');
  });
});