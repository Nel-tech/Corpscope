import { Search } from "lucide-react";
import { Button } from "./button";

export type PpaSearchFormProps = {
  action?: string;
  query?: string;
  queryName?: string;
  label?: string;
  placeholder?: string;
};

export function PpaSearchForm({
  action = "/",
  query = "",
  queryName = "q",
  label = "Search PPAs",
  placeholder = "Search by PPA name",
}: PpaSearchFormProps) {
  return (
    <form
      action={action}
      method="get"
      role="search"
      className="flex w-full max-w-2xl flex-col gap-2 sm:flex-row"
    >
      <label className="sr-only" htmlFor="ppa-search-query">
        {label}
      </label>
      <div className="ppa-search-field flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-border bg-surface px-3">
        <Search aria-hidden="true" size={20} className="shrink-0 text-muted" />
        <input
          id="ppa-search-query"
          name={queryName}
          type="search"
          defaultValue={query}
          placeholder={placeholder}
          className="ppa-search-input min-h-11 w-full min-w-0 border-0 bg-transparent text-ink outline-none placeholder:text-muted"
        />
      </div>
      <Button type="submit" className="w-full gap-2 sm:w-auto">
        <Search aria-hidden="true" size={18} />
        Search
      </Button>
    </form>
  );
}
