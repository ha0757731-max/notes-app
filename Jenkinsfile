pipeline {
    agent any

    options {
        disableConcurrentBuilds()
    }

    environment {
        TEST_REPO_URL = 'https://github.com/ha0757731-max/notes-selenium-tests.git'
        APP_URL       = 'http://localhost'
    }

    stages {

        stage('Checkout App') {
            steps {
                checkout scm
                script {
                    // Email of the person who made the push, read from the commit (NOT hard-coded)
                    env.COMMITTER_EMAIL = sh(script: "git log -1 --pretty=format:'%ae'", returnStdout: true).trim()
                    env.COMMITTER_NAME  = sh(script: "git log -1 --pretty=format:'%an'", returnStdout: true).trim()
                    env.COMMIT_ID       = sh(script: "git log -1 --pretty=format:'%h'", returnStdout: true).trim()
                    echo "Push by ${env.COMMITTER_NAME} <${env.COMMITTER_EMAIL}> commit ${env.COMMIT_ID}"
                }
            }
        }

        stage('Deploy (Docker Compose)') {
            steps {
                sh 'docker compose up -d --build'
                sh '''
                    for i in $(seq 1 60); do
                        if curl -fs http://localhost/health > /dev/null; then echo "App is up"; exit 0; fi
                        echo "waiting for app... ($i)"; sleep 3
                    done
                    echo "App did not come up"; docker compose logs; exit 1
                '''
            }
        }

        stage('Checkout Tests') {
            steps {
                sh 'rm -rf tests && git clone ${TEST_REPO_URL} tests'
            }
        }

        stage('Test (Selenium in Docker)') {
            steps {
                catchError(buildResult: 'UNSTABLE', stageResult: 'FAILURE') {
                    sh '''
                        docker run --rm --network host \
                            -e APP_URL=${APP_URL} \
                            -v "$PWD/tests":/usr/src/app \
                            -v "$HOME/.m2-docker":/root/.m2 \
                            -w /usr/src/app \
                            markhobson/maven-chrome:jdk-17 \
                            mvn -B clean test
                    '''
                }
            }
        }
    }

    post {
        always {
            sh 'docker run --rm -v "$PWD/tests":/t alpine chown -R $(id -u):$(id -g) /t || true'
            script {
                def total = 0
                def failed = 0
                def skipped = 0
                def passed = 0
                def summary = junit allowEmptyResults: true, testResults: 'tests/target/surefire-reports/*.xml'
                if (summary != null) {
                    total = summary.totalCount
                    failed = summary.failCount
                    skipped = summary.skipCount
                    passed = summary.passCount
                }
                if (env.COMMITTER_EMAIL) {
                    emailext(
                        to: env.COMMITTER_EMAIL,
                        subject: "[Jenkins] ${env.JOB_NAME} #${env.BUILD_NUMBER} - ${currentBuild.currentResult}",
                        mimeType: 'text/html',
                        attachLog: true,
                        body: """
                            <h2>Selenium test results</h2>
                            <p>Hello ${env.COMMITTER_NAME}, your push (commit <b>${env.COMMIT_ID}</b>) was built and tested.</p>
                            <table border="1" cellpadding="6" style="border-collapse:collapse">
                              <tr><td>Build status</td><td><b>${currentBuild.currentResult}</b></td></tr>
                              <tr><td>Total tests</td><td>${total}</td></tr>
                              <tr><td>Passed</td><td>${passed}</td></tr>
                              <tr><td>Failed</td><td>${failed}</td></tr>
                              <tr><td>Skipped</td><td>${skipped}</td></tr>
                            </table>
                            <p><a href="${env.BUILD_URL}">Open build</a> |
                               <a href="${env.BUILD_URL}testReport">Test report</a> |
                               <a href="${env.BUILD_URL}console">Console output</a></p>
                        """
                    )
                }
            }
        }
    }
}