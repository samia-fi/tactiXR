def test_multipart_limit(client):
    response = client.post('/api/board-vision/extract', content=b'x' * (12 * 1024 * 1024 + 1), headers={'Content-Type':'multipart/form-data; boundary=test'})
    assert response.status_code == 413
