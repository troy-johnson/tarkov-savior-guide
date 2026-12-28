package tasks

import "testing"

func TestKnown(t *testing.T) {
	if Count() < 100 {
		t.Fatalf("only %d ids", Count())
	}
	if !Known("5ae4493d86f7744b8e15aa8f") || Known("000000000000000000000000") {
		t.Fatal("lookup")
	}
	if Name("6b13e179f59dfc4a9f698e8d") != "Peace Begins with Me" {
		t.Fatal("hand-kept quest")
	}
	if Name("5ae4493d86f7744b8e15aa8f") != "A Big Loss" || Name("x") != "x" {
		t.Fatal("name")
	}
}
