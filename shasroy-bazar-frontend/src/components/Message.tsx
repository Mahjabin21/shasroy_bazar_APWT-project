
interface MessageProps {
    success?: string,
    error?: string,
}


export default function Message({ success, error }: MessageProps) {

    return (
        <>
            {
                (success) ? (
                    <p role="status" className="bg-mint-soft border border-mint-line text-primary font-medium rounded-[10px] p-3.5 my-4">{success}</p>
                ) : (<></>)
            }

            {
                (error) ? (
                    <p role="alert" className="bg-red-50 border border-red-200 text-danger font-medium rounded-[10px] p-3.5 my-4">{error}</p>
                ) : (<></>)
            }
        </>
    )

}
