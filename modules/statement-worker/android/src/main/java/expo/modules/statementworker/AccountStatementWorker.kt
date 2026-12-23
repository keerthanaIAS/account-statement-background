package expo.modules.statementworker

import android.content.ContentValues
import android.content.Context
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.io.IOException

class AccountStatementWorker(
    context: Context,
    params: WorkerParameters
) : Worker(context, params) {

    companion object {
    const val PREFS_NAME = "statement_poc"
    const val UNIQUE_WORK_NAME = "account_statement_job"
    const val NOTIFICATION_CHANNEL_ID = "statement_channel"
    const val NOTIFICATION_ID: Int = 1001
    const val MAX_ATTEMPTS: Int = 3
    }

    override fun doWork(): Result {

        val prefs = applicationContext.getSharedPreferences(
            PREFS_NAME,
            Context.MODE_PRIVATE
        )

        val accountName =
            inputData.getString("accountName") ?: "Shiv"

        val accountNumber =
            inputData.getString("accountNumber") ?: "1234567890"

        val simulateRetry =
            inputData.getBoolean("simulateRetry", false)

        val simulatePermanentFailure =
            inputData.getBoolean("simulatePermanentFailure", false)

        prefs.edit()
            .putString("statement_status", "RUNNING")
            .putString("statement_error", "")
            .putInt("statement_attempt", runAttemptCount + 1)
            .apply()

        try {

            /*
             * Permanent failure test.
             * This job fails without retrying.
             */
            if (simulatePermanentFailure) {

                val errorMessage =
                    "Simulated permanent failure for testing."

                saveFailure(prefs, errorMessage)

                showNotification(
                    "Statement Generation Failed",
                    "Your statement could not be generated. Open the app to retry."
                )

                return Result.failure()
            }

            /*
             * Temporary failure test.
             *
             * First two executions fail temporarily.
             * Third execution generates the PDF successfully.
             *
             * runAttemptCount:
             * First execution = 0
             * Second execution = 1
             * Third execution = 2
             */
            if (simulateRetry && runAttemptCount < 2) {

                val errorMessage =
                    "Simulated temporary failure. WorkManager will retry."

                prefs.edit()
                    .putString("statement_status", "RETRYING")
                    .putString("statement_error", errorMessage)
                    .apply()

                return Result.retry()
            }

            val pdfUri = generateStatement(
                accountName,
                accountNumber
            )

            prefs.edit()
                .putString("statement_status", "COMPLETED")
                .putString("statement_pdf_path", pdfUri)
                .putString(
                    "statement_completed_at",
                    System.currentTimeMillis().toString()
                )
                .putString("statement_error", "")
                .apply()

            showNotification(
                "Account Statement Ready",
                "Your account statement PDF has been generated."
            )

            return Result.success()

        } catch (e: Exception) {

            val errorMessage =
                e.message ?: "Unknown statement generation error"

            if (runAttemptCount < MAX_ATTEMPTS - 1) {

                prefs.edit()
                    .putString("statement_status", "RETRYING")
                    .putString("statement_error", errorMessage)
                    .apply()

                return Result.retry()
            }

            saveFailure(prefs, errorMessage)

            showNotification(
                "Statement Generation Failed",
                "Your statement could not be generated. Open the app to retry."
            )

            return Result.failure()
        }
    }

    private fun saveFailure(
        prefs: android.content.SharedPreferences,
        errorMessage: String
    ) {

        prefs.edit()
            .putString("statement_status", "FAILED")
            .putString("statement_error", errorMessage)
            .putString(
                "statement_completed_at",
                System.currentTimeMillis().toString()
            )
            .apply()
    }

    private fun generateStatement(
        accountName: String,
        accountNumber: String
    ): String {

        val pdf = PdfDocument()

        try {

            val pageInfo = PdfDocument.PageInfo.Builder(
                595,
                842,
                1
            ).create()

            val page = pdf.startPage(pageInfo)
            val canvas = page.canvas

            val titlePaint = Paint().apply {
                textSize = 24f
                typeface = Typeface.create(
                    Typeface.DEFAULT,
                    Typeface.BOLD
                )
            }

            val normalPaint = Paint().apply {
                textSize = 15f
            }

            val headingPaint = Paint().apply {
                textSize = 17f
                typeface = Typeface.create(
                    Typeface.DEFAULT,
                    Typeface.BOLD
                )
            }

            canvas.drawText(
                "ACCOUNT STATEMENT",
                40f,
                60f,
                titlePaint
            )

            canvas.drawText(
                "Account Holder: $accountName",
                40f,
                110f,
                normalPaint
            )

            canvas.drawText(
                "Account Number: $accountNumber",
                40f,
                140f,
                normalPaint
            )

            canvas.drawText(
                "Statement Period: December 2026",
                40f,
                170f,
                normalPaint
            )

            canvas.drawText(
                "Date          Description        Debit       Credit",
                40f,
                230f,
                headingPaint
            )

            canvas.drawText(
                "01 Dec        Opening Balance",
                40f,
                270f,
                normalPaint
            )

            canvas.drawText(
                "03 Dec        Shopping           2000",
                40f,
                310f,
                normalPaint
            )

            canvas.drawText(
                "05 Dec        Salary                         25000",
                40f,
                350f,
                normalPaint
            )

            canvas.drawText(
                "08 Dec        Electricity Bill   1500",
                40f,
                390f,
                normalPaint
            )

            canvas.drawText(
                "Closing Balance: Rs. 31500",
                40f,
                460f,
                headingPaint
            )

            canvas.drawText(
                "Generated by Android Background Worker",
                40f,
                520f,
                normalPaint
            )

            pdf.finishPage(page)

            return savePdfToDownloads(pdf)

        } catch (e: Exception) {
            pdf.close()
            throw e
        }
    }

    private fun savePdfToDownloads(
        pdf: PdfDocument
    ): String {

        val resolver = applicationContext.contentResolver

        val fileName =
            "Statement-${System.currentTimeMillis()}.pdf"

        val values = ContentValues().apply {
            put(
                MediaStore.MediaColumns.DISPLAY_NAME,
                fileName
            )

            put(
                MediaStore.MediaColumns.MIME_TYPE,
                "application/pdf"
            )

            put(
                MediaStore.MediaColumns.RELATIVE_PATH,
                Environment.DIRECTORY_DOWNLOADS +
                    "/AccountStatements"
            )

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
        }

        val uri = resolver.insert(
            MediaStore.Downloads.EXTERNAL_CONTENT_URI,
            values
        ) ?: throw IOException(
            "Unable to create PDF in Downloads"
        )

        try {

            resolver.openOutputStream(uri)?.use { outputStream ->
                pdf.writeTo(outputStream)
            } ?: throw IOException(
                "Unable to open PDF output stream"
            )

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {

                val completedValues = ContentValues().apply {
                    put(MediaStore.MediaColumns.IS_PENDING, 0)
                }

                resolver.update(
                    uri,
                    completedValues,
                    null,
                    null
                )
            }

            return uri.toString()

        } catch (e: Exception) {

            resolver.delete(uri, null, null)

            throw e

        } finally {
            pdf.close()
        }
    }

    private fun showNotification(
        title: String,
        message: String
    ) {

        val manager =
            applicationContext.getSystemService(
                Context.NOTIFICATION_SERVICE
            ) as NotificationManager

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {

            val channel = NotificationChannel(
                NOTIFICATION_CHANNEL_ID,
                "Account Statement",
                NotificationManager.IMPORTANCE_HIGH
            )

            manager.createNotificationChannel(channel)
        }

        val notification =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {

                Notification.Builder(
                    applicationContext,
                    NOTIFICATION_CHANNEL_ID
                )

            } else {

                @Suppress("DEPRECATION")
                Notification.Builder(applicationContext)
            }
                .setContentTitle(title)
                .setContentText(message)
                .setSmallIcon(android.R.drawable.ic_menu_save)
                .setAutoCancel(true)
                .build()

        manager.notify(
            NOTIFICATION_ID,
            notification
        )
    }
}