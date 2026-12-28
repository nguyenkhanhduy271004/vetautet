import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/i18n/i18n-provider", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

const { Field, Form } = await import("./Form");
const { Input } = await import("./Input");

afterEach(cleanup);

function Sample({ onSubmit }: { onSubmit: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  return (
    <Form onSubmit={onSubmit}>
      <Field id="name" label="Name" required>
        <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field id="email" label="Email">
        <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <button type="button" onClick={() => setName("Filled by code")}>fill</button>
      <button type="submit">send</button>
    </Form>
  );
}

const input = (id: string) => document.getElementById(id) as HTMLInputElement;
const type = (id: string, value: string) => fireEvent.change(input(id), { target: { value } });
const send = () => fireEvent.click(screen.getByText("send"));

it("shows each error under its field, focuses the first one and does not submit", () => {
  const onSubmit = vi.fn();
  render(<Sample onSubmit={onSubmit} />);
  expect(document.querySelector("form")?.noValidate).toBe(true);
  expect(screen.queryByRole("alert")).toBeNull();

  type("name", "   ");
  type("email", "nope");
  send();

  expect(onSubmit).not.toHaveBeenCalled();
  expect(document.getElementById("name-error")?.textContent).toBe("common.validation.required");
  expect(document.getElementById("email-error")?.textContent).toBe("common.validation.email");
  expect(input("name").getAttribute("aria-describedby")).toBe("name-error");
  expect(document.activeElement).toBe(input("name"));
});

it("drops an error once the field is right, however it was changed, and then submits", () => {
  const onSubmit = vi.fn();
  render(<Sample onSubmit={onSubmit} />);
  send();
  expect(document.getElementById("name-error")).not.toBeNull();

  fireEvent.click(screen.getByText("fill"));
  expect(document.getElementById("name-error")).toBeNull();
  send();
  expect(onSubmit).toHaveBeenCalledOnce();
});

it("marks required labels only", () => {
  render(<Sample onSubmit={vi.fn()} />);
  expect(document.querySelector('label[for="name"]')?.textContent).toBe("Name*");
  expect(document.querySelector('label[for="email"]')?.textContent).toBe("Email");
});
