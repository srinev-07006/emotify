import { render, screen } from '@testing-library/react';
import App from './App';

test('renders login screen by default', () => {
  render(<App />);
  const titleElement = screen.getByText(/log in to emotify/i);
  expect(titleElement).toBeInTheDocument();
});
