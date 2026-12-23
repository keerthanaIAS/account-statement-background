
package expo.modules.statementworker

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.work.*
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.TimeUnit

class StatementWorkerModule : Module() {

    override fun definition() = ModuleDefinition {

        Name("StatementWorker")

        AsyncFunction("scheduleStatement") {
            accountName: String,
            accountNumber: String ->

            val context =
                appContext.reactContext?.applicationContext
                    ?: throw Exception("Android context unavailable")

            val prefs = context.getSharedPreferences(
                "statement_poc",
                Context.MODE_PRIVATE
            )

            val inputData = workDataOf(
                "accountName" to accountName,
                "accountNumber" to accountNumber
            )

            val request =
                OneTimeWorkRequestBuilder<AccountStatementWorker>()
                    .setInitialDelay(5, TimeUnit.MINUTES)
                    .setInputData(inputData)
                    .build()

            WorkManager.getInstance(context)
                .enqueueUniqueWork(
                    "account_statement_job",
                    ExistingWorkPolicy.REPLACE,
                    request
                )

            prefs.edit()
                .putString("statement_status", "SCHEDULED")
                .putString("statement_pdf_path", "")
                .putString("statement_error", "")
                .putString("statement_completed_at", "")
                .putString(
                    "statement_scheduled_at",
                    System.currentTimeMillis().toString()
                )
                .apply()

            request.id.toString()
        }

        AsyncFunction("getStatementStatus") {

            val context =
                appContext.reactContext?.applicationContext
                    ?: throw Exception("Android context unavailable")

            val prefs = context.getSharedPreferences(
                "statement_poc",
                Context.MODE_PRIVATE
            )

            val workInfos = WorkManager.getInstance(context)
                .getWorkInfosForUniqueWork(
                    "account_statement_job"
                )
                .get()

            val workInfo = workInfos.firstOrNull()

            val actualStatus = when (workInfo?.state) {
                WorkInfo.State.ENQUEUED -> "SCHEDULED"
                WorkInfo.State.RUNNING -> "RUNNING"
                WorkInfo.State.SUCCEEDED -> "COMPLETED"
                WorkInfo.State.FAILED -> "FAILED"
                WorkInfo.State.CANCELLED -> "CANCELLED"

                else -> prefs.getString(
                    "statement_status",
                    "NOT_REQUESTED"
                )
            }

            mapOf(
                "status" to actualStatus,
                "workState" to workInfo?.state?.name,
                "workId" to workInfo?.id?.toString(),
                "runAttemptCount" to workInfo?.runAttemptCount,
                "pdfPath" to prefs.getString(
                    "statement_pdf_path",
                    ""
                ),
                "scheduledAt" to prefs.getString(
                    "statement_scheduled_at",
                    ""
                ),
                "completedAt" to prefs.getString(
                    "statement_completed_at",
                    ""
                ),
                "error" to prefs.getString(
                    "statement_error",
                    ""
                )
            )
        }

        AsyncFunction("openStatement") {

            val context =
                appContext.reactContext?.applicationContext
                    ?: throw Exception("Android context unavailable")

            val prefs = context.getSharedPreferences(
                "statement_poc",
                Context.MODE_PRIVATE
            )

            val pdfUriString = prefs.getString(
                "statement_pdf_path",
                null
            ) ?: throw Exception(
                "Statement PDF has not been generated"
            )

            val pdfUri = Uri.parse(pdfUriString)

            val viewIntent = Intent(
                Intent.ACTION_VIEW
            ).apply {
                setDataAndType(
                    pdfUri,
                    "application/pdf"
                )

                addFlags(
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                )
            }

            val chooser = Intent.createChooser(
                viewIntent,
                "Open Account Statement"
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }

            context.startActivity(chooser)

            true
        }

        AsyncFunction("cancelStatement") {

            val context =
                appContext.reactContext?.applicationContext
                    ?: throw Exception("Android context unavailable")

            WorkManager.getInstance(context)
                .cancelUniqueWork("account_statement_job")

            context.getSharedPreferences(
                "statement_poc",
                Context.MODE_PRIVATE
            ).edit()
                .putString("statement_status", "CANCELLED")
                .apply()

            true
        }
    }
}
