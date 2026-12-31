interface ListStateProps {
    loading: boolean,
    error?: string,
    count: number,              // how many items are shown now
    emptyText: string,
    onRetry?: () => void,
}


// What a list shows when there are no rows: loading, an error or an empty message.
// Put it right under the table or the cards.
export default function ListState({ loading, error, count, emptyText, onRetry }: ListStateProps) {

    if (error) {
        return (
            <div role="alert" className="text-center px-6 py-10">
                <p className="font-serif text-xl font-bold text-heading">This could not be loaded</p>
                <p className="text-muted mt-1.5 mb-4">{error}</p>
                {(onRetry) ? (<button className="btn btn-white" onClick={onRetry}>Try again</button>) : (<></>)}
            </div>
        )
    }

    // rows that are already on the page stay while they are loaded again
    if (count > 0) {
        return <></>
    }

    if (loading) {
        return (
            <div role="status" className="p-6">
                <span className="sr-only">Loading...</span>
                {
                    [1, 2, 3, 4].map((n) => (
                        <div key={n} className="h-5 rounded-lg bg-cream mb-4 last:mb-0 motion-safe:animate-pulse"></div>
                    ))
                }
            </div>
        )
    }

    return <p className="text-muted text-center px-6 py-10">{emptyText}</p>
}
