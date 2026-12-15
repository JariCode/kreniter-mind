const mongoose = require('mongoose')
const {
  USER_DATA_MODELS,
  ACCOUNT_MODEL,
  ownerFilter,
  readParentIds,
} = require('./userDataModels')

// Which models hold a user's data, and how each one is tied to the user,
// comes from USER_DATA_MODELS in userDataModels.js -- the same list the data
// download and its summary use, so nothing can be left out of one of them.

function getBucket(bucketName) {
  const db = mongoose.connection.db

  if (!db) {
    throw new Error('Database connection is not ready')
  }

  return new mongoose.mongo.GridFSBucket(db, { bucketName })
}

// Deletes every document of every USER_DATA_MODELS entry for this user,
// inside the given transaction. Returns the deleted counts by entry key, and
// the GridFS contents to remove once the transaction has committed (GridFS's
// own collections are not part of the transaction).
async function deleteOwnedData(userId, session) {
  // Documents owned through a parent (AI messages through conversations)
  // are found by the parent's ids, read before anything is deleted.
  const parentIds = await readParentIds(userId, session)

  const gridFsContents = []

  for (const entry of USER_DATA_MODELS) {
    if (!entry.gridFs) {
      continue
    }

    const documents = await entry.model
      .find(
        ownerFilter(entry, userId, parentIds),
        `_id ${entry.gridFs.idField}`
      )
      .session(session)

    for (const document of documents) {
      gridFsContents.push({
        bucketName: entry.gridFs.bucketName,
        id: document[entry.gridFs.idField],
      })
    }
  }

  const results = await Promise.all(
    USER_DATA_MODELS.map((entry) =>
      entry.model.deleteMany(ownerFilter(entry, userId, parentIds), {
        session,
      })
    )
  )

  const counts = {}

  USER_DATA_MODELS.forEach((entry, index) => {
    counts[entry.key] = results[index].deletedCount
  })

  return { counts, gridFsContents }
}

// Removes GridFS contents after their documents are gone. A content that is
// already missing is not a failure: nothing is left behind either way.
async function deleteGridFsContents(gridFsContents) {
  let deleted = 0

  for (const { bucketName, id } of gridFsContents) {
    try {
      await getBucket(bucketName).delete(id)
      deleted += 1
    } catch (error) {
      if (error.message && error.message.includes('FileNotFound')) {
        continue
      }

      console.error(
        'Failed to delete a GridFS file while deleting user data:',
        error
      )
    }
  }

  return deleted
}

// Runs deleteOwnedData in one transaction, optionally deleting the account
// row too, then removes the GridFS contents. Safe to call more than once for
// the same userId: every step is scoped by userId, so a second run deletes
// nothing and still returns a result.
async function deleteUserDataInTransaction(userId, { deleteAccount }) {
  const session = await mongoose.startSession()

  let result = null
  let gridFsContents = []

  try {
    await session.withTransaction(async () => {
      const owned = await deleteOwnedData(userId, session)

      gridFsContents = owned.gridFsContents
      result = owned.counts

      if (deleteAccount) {
        const user = await ACCOUNT_MODEL.deleteOne(
          { _id: userId },
          { session }
        )

        result.user = user.deletedCount
      }
    })
  } finally {
    await session.endSession()
  }

  result.gridFsFiles = await deleteGridFsContents(gridFsContents)

  return result
}

// The account was deleted in Clerk: deletes everything, the User row too.
async function deleteAllUserData(userId) {
  return deleteUserDataInTransaction(userId, { deleteAccount: true })
}

// Settings > Data: deletes the app data but keeps the account, so the User
// row and its settings stay and the user stays signed in.
async function deleteAppData(userId) {
  return deleteUserDataInTransaction(userId, { deleteAccount: false })
}

module.exports = {
  deleteAllUserData,
  deleteAppData,
}
