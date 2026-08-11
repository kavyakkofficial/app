import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App';

test('renders literary roulette title and navigation', () => {
  render(<App />);
  const titleElement = screen.getAllByText(/The Literary Roulette/i)[0];
  expect(titleElement).toBeInTheDocument();

  const rouletteNav = screen.getByTestId('nav-roulette');
  expect(rouletteNav).toBeInTheDocument();
});

test('can switch to library view', () => {
  render(<App />);
  const libraryNav = screen.getByTestId('nav-library');
  fireEvent.click(libraryNav);

  const libraryHeader = screen.getByText(/Curated Literary Library/i);
  expect(libraryHeader).toBeInTheDocument();
});

test('can switch to add pick view', () => {
  render(<App />);
  const addNav = screen.getByTestId('nav-add');
  fireEvent.click(addNav);

  const addHeader = screen.getByText(/Contribute to the Roulette/i);
  expect(addHeader).toBeInTheDocument();
});

test('can switch to history view', () => {
  render(<App />);
  const historyNav = screen.getByTestId('nav-history');
  fireEvent.click(historyNav);

  const historyHeader = screen.getByText(/Anonymous Session History & Reflections/i);
  expect(historyHeader).toBeInTheDocument();
});
