import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import Textarea from "../components/ui/Textarea";
import Select from "../components/ui/Select";
import Checkbox from "../components/ui/Checkbox";
import RadioGroup from "../components/ui/RadioGroup";
import FormField from "../components/ui/FormField";
import DataTable from "../components/ui/DataTable";
import Pagination from "../components/ui/Pagination";
import SearchInput from "../components/ui/SearchInput";
import FilterBar from "../components/ui/FilterBar";
import AsyncState from "../components/ui/AsyncState";

describe("Form controls", () => {
  it("associates labels, required state and errors", () => {
    render(
      <FormField
        label="Amount"
        required
        error="Required amount"
        description="Enter amount"
      >
        {(props) => <Input {...props} numericAlign />}
      </FormField>,
    );
    const input = screen.getByRole("textbox", { name: "Amount" });
    expect(input).toBeRequired();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter amount Required amount");
    expect(input).toHaveClass("ui-numeric");
  });
  it("preserves textarea input", () => {
    render(<Textarea aria-label="Notes" />);
    const input = screen.getByRole("textbox", { name: "Notes" });
    fireEvent.change(input, { target: { value: "Example note" } });
    expect(input).toHaveValue("Example note");
    expect(input).toHaveAttribute("rows", "3");
  });
  it("supports select options and disabled options", () => {
    render(
      <Select
        aria-label="Status"
        required
        options={[
          { value: "active", label: "Active" },
          { value: "closed", label: "Closed", disabled: true },
        ]}
      />,
    );
    const select = screen.getByRole("combobox");
    expect(select).toBeRequired();
    expect(screen.getByRole("option", { name: "Closed" })).toBeDisabled();
    fireEvent.change(select, { target: { value: "active" } });
    expect(select).toHaveValue("active");
  });
  it("supports checkbox selection and error association", () => {
    render(<Checkbox label="Accept" error="Acceptance required" />);
    const checkbox = screen.getByRole("checkbox", { name: "Accept" });
    expect(checkbox).toHaveAccessibleDescription("Acceptance required");
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
  });
  it("supports mutually exclusive radio selection", () => {
    render(
      <RadioGroup
        name="status"
        label="Status"
        options={[
          { value: "a", label: "Active" },
          { value: "b", label: "Inactive" },
        ]}
        defaultValue="a"
      />,
    );
    const first = screen.getByRole("radio", { name: "Active" });
    const second = screen.getByRole("radio", { name: "Inactive" });
    expect(first).toBeChecked();
    fireEvent.click(second);
    expect(second).toBeChecked();
    expect(first).not.toBeChecked();
  });
  it("prevents button clicks while loading", () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Save</Button>);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(
      <Button onClick={onClick} loading>
        Save
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Processing..." });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("Table and filters", () => {
  it("preserves precision and requests controlled sorting", () => {
    const onSortChange = vi.fn();
    const rows = [
      { id: "900719925474099312345", amount: "9007199254740993.123456" },
    ];
    render(
      <DataTable
        ariaLabel="Invoices"
        rows={rows}
        getRowKey={(row) => row.id}
        columns={[
          {
            key: "amount",
            header: "Amount",
            render: (row) => row.amount,
            sortable: true,
          },
        ]}
        sort={{ key: "amount", direction: "asc" }}
        onSortChange={onSortChange}
      />,
    );
    expect(
      screen.getByRole("cell", { name: rows[0].amount }),
    ).toBeInTheDocument();
    expect(screen.getByRole("columnheader")).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    fireEvent.click(screen.getByRole("button", { name: "Amount" }));
    expect(onSortChange).toHaveBeenCalledWith({
      key: "amount",
      direction: "desc",
    });
  });
  it("renders an empty table", () => {
    render(
      <DataTable<string>
        ariaLabel="Invoices"
        rows={[]}
        getRowKey={(row) => row}
        columns={[{ key: "name", header: "Name", render: (row) => row }]}
      />,
    );
    expect(
      screen.getByRole("cell", { name: "No records found." }),
    ).toBeInTheDocument();
  });
  it("requests page and page-size changes", () => {
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();
    render(
      <Pagination
        page={1}
        pageSize={25}
        totalRecords={60}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Go to previous page" }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(onPageChange).toHaveBeenCalledWith(2);
    fireEvent.change(screen.getByRole("combobox", { name: "Rows per page" }), {
      target: { value: "50" },
    });
    expect(onPageSizeChange).toHaveBeenCalledWith(50);
  });
  it("disables navigation for empty results", () => {
    render(
      <Pagination
        page={99}
        pageSize={25}
        totalRecords={0}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Go to previous page" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Go to next page" }),
    ).toBeDisabled();
  });
  it("clears search and restores focus", () => {
    const onChange = vi.fn();
    render(<SearchInput value="invoice" onChange={onChange} />);
    const input = screen.getByRole("searchbox", { name: "Search" });
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(onChange).toHaveBeenCalledWith("");
    expect(input).toHaveFocus();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onChange).toHaveBeenCalledTimes(2);
  });
  it("applies and resets filters and blocks busy actions", () => {
    const onApply = vi.fn();
    const onReset = vi.fn();
    const { rerender } = render(
      <FilterBar onApply={onApply} onReset={onReset} activeFilterCount={2}>
        <Input aria-label="Filter" />
      </FilterBar>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("2 active");
    fireEvent.click(screen.getByRole("button", { name: "Apply Filters" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onReset).toHaveBeenCalledTimes(1);
    rerender(
      <FilterBar onApply={onApply} onReset={onReset} loading>
        <Input aria-label="Filter" />
      </FilterBar>,
    );
    expect(screen.getByRole("textbox", { name: "Filter" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Applying..." })).toBeDisabled();
  });
});

describe("Asynchronous content", () => {
  it("switches between loading, empty, error and success", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <AsyncState status="loading">Records</AsyncState>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Loading...");
    expect(screen.queryByText("Records")).not.toBeInTheDocument();
    rerender(
      <AsyncState status="empty" emptyVariant="search">
        Records
      </AsyncState>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("No matching records");
    rerender(
      <AsyncState status="error" onRetry={onRetry}>
        Records
      </AsyncState>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to load content",
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    rerender(
      <AsyncState status="success" refreshing>
        Records
      </AsyncState>,
    );
    expect(screen.getByText("Records")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Refreshing...");
  });
});
