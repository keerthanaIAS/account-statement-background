package expo.modules.statementworker

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.work.BackoffPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.workDataOf
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.TimeUnit

class StatementWorkerModule : Module() {

    private fun enqueueStatement(
        context: Context,
        accountName: String,
        accountNumber: String,
        simulateRetry: Boolean,
        simulatePermanentFailure: Boolean,
        delayMinutes: Int
    ): String {

        val prefs = context.getSharedPreferences(
            AccountStatementWorker.PREFS_NAME,
            Context.MODE_PRIVATE
        )

        val inputData = workDataOf(
            "accountName" to accountName,
            "accountNumber" to accountNumber,
            "simulateRetry" to simulateRetry,
            "simulatePermanentFailure" to simulatePermanentFailure
        )

        val request =
            OneTimeWorkRequestBuilder<AccountStatementWorker>()
                .setInitialDelay(
                    delayMinutes.coerceIn(1, 60).toLong(),
                    TimeUnit.MINUTES
                )
                .setInputData(inputData)
                .setBackoffCriteria(
                    BackoffPolicy.EXPONENTIAL,
                    30,
                    TimeUnit.SECONDS
                )
                .build()

        WorkManager.getInstance(context)
            .enqueueUniqueWork(
                AccountStatementWorker.UNIQUE_WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                request
            )

        prefs.edit()
            .putString("statement_status", "SCHEDULED")
            .putString("statement_pdf_path", "")
            .putString("statement_error", "")
            .putString("statement_account_name", accountName)
            .putString("statement_account_number", accountNumber)
            .putInt("statement_delay_minutes", delayMinutes)
            .putString(
                "statement_scheduled_at",
                System.currentTimeMillis().toString()
            )
            .apply()

        return request.id.toString()
    }

    override fun definition() = ModuleDefinition {

        Name("StatementWorker")

        AsyncFunction("scheduleStatement") {
            accountName: String,
            accountNumber: String,
            simulateRetry: Boolean,
            simulatePermanentFailure: Boolean,
            delayMinutes: Int ->

            val context =
                appContext.reactContext?.applicationContext
                    ?: throw Exception("Android context unavailable")

            enqueueStatement(
                context,
                accountName,
                accountNumber,
                simulateRetry,
                simulatePermanentFailure,
                delayMinutes
            )
        }

        AsyncFunction("getStatementStatus") {

            val context =
                appContext.reactContext?.applicationContext
                    ?: throw Exception("Android context unavailable")

            val prefs = context.getSharedPreferences(
                AccountStatementWorker.PREFS_NAME,
                Context.MODE_PRIVATE
            )

            val workInfos = WorkManager.getInstance(context)
                .getWorkInfosForUniqueWork(
                    AccountStatementWorker.UNIQUE_WORK_NAME
                )
                .get()

            val workInfo = workInfos.firstOrNull()

            val actualStatus = when (workInfo?.state) {

                WorkInfo.State.ENQUEUED ->
                    if (workInfo.runAttemptCount > 0) {
                        "RETRYING"
                    } else {
                        "SCHEDULED"
                    }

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

        AsyncFunction("rescheduleStatement") {

            val context =
                appContext.reactContext?.applicationContext
                    ?: throw Exception("Android context unavailable")

            val prefs = context.getSharedPreferences(
                AccountStatementWorker.PREFS_NAME,
                Context.MODE_PRIVATE
            )

            val accountName = prefs.getString(
                "statement_account_name",
                "Shiv"
            ) ?: "Shiv"

            val accountNumber = prefs.getString(
                "statement_account_number",
                "1234567890"
            ) ?: "1234567890"

            enqueueStatement(
                context,
                accountName,
                accountNumber,
                false,
                false,
                1
            )
        }

        AsyncFunction("openStatement") {

            val context =
                appContext.reactContext?.applicationContext
                    ?: throw Exception("Android context unavailable")

            val prefs = context.getSharedPreferences(
                AccountStatementWorker.PREFS_NAME,
                Context.MODE_PRIVATE
            )

            val pdfUriString = prefs.getString(
                "statement_pdf_path",
                null
            ) ?: throw Exception("Statement PDF not found")

            val pdfUri = Uri.parse(pdfUriString)

            val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(pdfUri, "application/pdf")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }

            val chooser = Intent.createChooser(
                viewIntent,
                "Open Account Statement"
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }

            context.startActivity(chooser)

            true
        }

        AsyncFunction("cancelStatement") {

            val context =
                appContext.reactContext?.applicationContext
                    ?: throw Exception("Android context unavailable")

            WorkManager.getInstance(context)
                .cancelUniqueWork(
                    AccountStatementWorker.UNIQUE_WORK_NAME
                )

            context.getSharedPreferences(
                AccountStatementWorker.PREFS_NAME,
                Context.MODE_PRIVATE
            ).edit()
                .putString("statement_status", "CANCELLED")
                .apply()

            true
        }
    }
}