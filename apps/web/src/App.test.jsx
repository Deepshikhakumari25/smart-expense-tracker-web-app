import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import App from "./App";

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn()
}));

vi.mock("./services/api", () => ({ default: apiMock }));

beforeEach(() => {
  localStorage.clear();
  apiMock.get.mockReset();
  apiMock.post.mockReset();
  apiMock.patch.mockReset();
  apiMock.delete.mockReset();
});

afterEach(() => cleanup());

describe("authentication shell", () => {
  it("renders the login form when no token exists", () => {
    localStorage.removeItem("expense_token");
    render(<MemoryRouter><App /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
  });

  it("renders the registration form", () => {
    render(<MemoryRouter initialEntries={["/register"]}><App /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Create account" })).toBeInTheDocument();
  });

  it("submits login credentials through the API client", async () => {
    apiMock.post.mockResolvedValue({ data: { token: "test-token", user: { id: "u1", name: "Test User", email: "test@example.com" } } });
    apiMock.get.mockResolvedValue({ data: { id: "u1", name: "Test User", email: "test@example.com" } });
    render(<MemoryRouter initialEntries={["/login"]}><App /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Test@12345" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith("/auth/login", expect.objectContaining({ email: "test@example.com" })));
  });

  it("keeps protected routes behind authentication", async () => {
    localStorage.setItem("expense_token", "expired-token");
    apiMock.get.mockRejectedValue({ response: { status: 401 } });
    render(<MemoryRouter initialEntries={["/"]}><App /></MemoryRouter>);
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledWith("/auth/me"));
  });
});
