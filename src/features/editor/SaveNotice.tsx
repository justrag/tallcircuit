type Props = {
  readonly isOutdated: boolean
  readonly isBusy: boolean
  readonly error: string | undefined
  readonly onSaveCopy: () => void
  readonly onDiscard: () => void
}

/** Explains why a project was not saved, and what the user can do about it. */
export const SaveNotice = ({ isOutdated, isBusy, error, onSaveCopy, onDiscard }: Props) => {
  if (!isOutdated && error === undefined) return null
  return (
    <div className="save-notice" role="alert">
      {isOutdated && (
        <>
          <p>A newer version of this project was saved in another tab. Your changes here are not saved.</p>
          <div>
            <button type="button" onClick={onSaveCopy} disabled={isBusy}>Save mine as a new project</button>
            <button type="button" onClick={onDiscard} disabled={isBusy}>Discard mine and open the newer version</button>
          </div>
        </>
      )}
      {error !== undefined && <p>{error}</p>}
    </div>
  )
}
