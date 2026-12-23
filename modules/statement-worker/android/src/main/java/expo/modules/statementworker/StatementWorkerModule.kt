
package expo.modules.statementworker

import android.content.Context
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
                    .setInitialDelay(30, TimeUnit.MINUTES)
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

            mapOf(
                "status" to prefs.getString(
                    "statement_status",
                    "NOT_REQUESTED"
                ),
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
