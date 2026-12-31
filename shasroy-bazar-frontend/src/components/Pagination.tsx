interface PaginationProps {
    page: number,
    totalPages: number,
    onChange: (page: number) => void,
}


export default function Pagination({ page, totalPages, onChange }: PaginationProps) {

    if (totalPages <= 1) {
        return <></>
    }

    return (
        <nav aria-label="Pages" className="flex items-center gap-3">
            <button className="btn btn-white" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
            <span>Page {page} of {totalPages}</span>
            <button className="btn btn-white" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Next</button>
        </nav>
    )
}
